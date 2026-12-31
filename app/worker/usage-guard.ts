import { DurableObject } from "cloudflare:workers";

export const DAILY_AI_BUDGET = 8000;

export const CHAT_RESERVATION = 120;
export const EVALUATION_RESERVATION = 150;

export const MAX_DAILY_BROWSER_SESSIONS = 5;
export const MAX_DAILY_IP_SESSIONS = 10;

const MAX_DAILY_GLOBAL_SESSIONS = 100;

const MAX_REQUESTS_PER_MINUTE = 60;
const MAX_START_ATTEMPTS_PER_MINUTE = 6;

export type AiOperation = "chat" | "evaluation";

export type GuardResult =
  | {
      allowed: true;
      remaining?: number;
    }
  | {
      allowed: false;
      retryAfter: number;
      error: string;
    };

interface DailyUsage {
  day: string;
  reservedNeurons: number;
  chatAttempts: number;
  evaluationAttempts: number;
  sessionsCreated: number;
}

interface DailyCounter {
  day: string;
  count: number;
}

interface MinuteCounter {
  minute: number;
  count: number;
}

function utcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

function secondsUntilMidnight(): number {
  const now = new Date();

  const midnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
  );

  return Math.max(
    1,
    Math.ceil((midnight - now.getTime()) / 1000),
  );
}

function freshDailyUsage(
  day: string,
): DailyUsage {
  return {
    day,
    reservedNeurons: 0,
    chatAttempts: 0,
    evaluationAttempts: 0,
    sessionsCreated: 0,
  };
}

export class UsageGuard extends DurableObject {
  private readonly usageKey = "daily-usage";

  // Keep the daily counters bounded and remove expired keys.
  private async scheduleCleanup(): Promise<void> {
    const existingAlarm =
      await this.ctx.storage.getAlarm();

    if (existingAlarm === null) {
      await this.ctx.storage.setAlarm(
        Date.now() + 60 * 60 * 1000,
      );
    }
  }

  // Reserve AI budget before inference.
  // Transactions prevent concurrent requests from overspending.
  async reserveAi(
    operation: AiOperation,
  ): Promise<GuardResult> {
    if (
      operation !== "chat" &&
      operation !== "evaluation"
    ) {
      throw new Error("Invalid AI operation");
    }

    const reservation =
      operation === "chat"
        ? CHAT_RESERVATION
        : EVALUATION_RESERVATION;

    const day = utcDay();

    return this.ctx.storage.transaction(
      async (transaction): Promise<GuardResult> => {
        const existing =
          await transaction.get<DailyUsage>(
            this.usageKey,
          );

        const usage =
          existing?.day === day
            ? existing
            : freshDailyUsage(day);

        if (
          usage.reservedNeurons + reservation >
          DAILY_AI_BUDGET
        ) {
          return {
            allowed: false,
            retryAfter: secondsUntilMidnight(),
            error:
              "The daily AI budget has been reached. Please try again after midnight UTC.",
          };
        }

        usage.reservedNeurons += reservation;

        if (operation === "chat") {
          usage.chatAttempts += 1;
        } else {
          usage.evaluationAttempts += 1;
        }

        await transaction.put(
          this.usageKey,
          usage,
        );

        return {
          allowed: true,
          remaining:
            DAILY_AI_BUDGET -
            usage.reservedNeurons,
        };
      },
    );
  }

  // Limit investigation creation by signed browser identity,
  // hashed IP identity and total application volume.
  async reserveSession(
    browserId: string,
    ipHash: string,
  ): Promise<GuardResult> {
    await this.scheduleCleanup();

    const day = utcDay();

    const browserKey =
      `browser:${browserId}`;

    const ipKey =
      `ip:${ipHash}`;

    return this.ctx.storage.transaction(
      async (transaction): Promise<GuardResult> => {
        const browser =
          await transaction.get<DailyCounter>(
            browserKey,
          );

        const ip =
          await transaction.get<DailyCounter>(
            ipKey,
          );

        const existing =
          await transaction.get<DailyUsage>(
            this.usageKey,
          );

        const browserCount =
          browser?.day === day
            ? browser.count
            : 0;

        const ipCount =
          ip?.day === day
            ? ip.count
            : 0;

        const usage =
          existing?.day === day
            ? existing
            : freshDailyUsage(day);

        if (
          browserCount >=
          MAX_DAILY_BROWSER_SESSIONS
        ) {
          return {
            allowed: false,
            retryAfter: secondsUntilMidnight(),
            error:
              "You have reached the daily investigation limit. Please try again tomorrow.",
          };
        }

        if (
          ipCount >= MAX_DAILY_IP_SESSIONS ||
          usage.sessionsCreated >=
            MAX_DAILY_GLOBAL_SESSIONS
        ) {
          return {
            allowed: false,
            retryAfter: secondsUntilMidnight(),
            error:
              "The daily investigation creation limit has been reached.",
          };
        }

        usage.sessionsCreated += 1;

        await transaction.put(browserKey, {
          day,
          count: browserCount + 1,
        });

        await transaction.put(ipKey, {
          day,
          count: ipCount + 1,
        });

        await transaction.put(
          this.usageKey,
          usage,
        );

        return {
          allowed: true,
          remaining:
            MAX_DAILY_BROWSER_SESSIONS -
            browserCount - 1,
        };
      },
    );
  }

  // Apply fixed-window request throttling.
  async allowRequest(
    ipHash: string,
    scope: "api" | "start",
  ): Promise<GuardResult> {
    await this.scheduleCleanup();

    const minute = Math.floor(
      Date.now() / 60_000,
    );

    const key =
      `rate:${scope}:${ipHash}`;

    const limit =
      scope === "start"
        ? MAX_START_ATTEMPTS_PER_MINUTE
        : MAX_REQUESTS_PER_MINUTE;

    return this.ctx.storage.transaction(
      async (transaction): Promise<GuardResult> => {
        const existing =
          await transaction.get<MinuteCounter>(
            key,
          );

        const count =
          existing?.minute === minute
            ? existing.count
            : 0;

        if (count >= limit) {
          return {
            allowed: false,
            retryAfter: Math.max(
              1,
              60 - Math.floor(
                (Date.now() % 60_000) / 1000,
              ),
            ),
            error:
              "Too many requests. Please try again shortly.",
          };
        }

        await transaction.put(key, {
          minute,
          count: count + 1,
        });

        return {
          allowed: true,
          remaining: limit - count - 1,
        };
      },
    );
  }

  // Remove expired rate-limit records in bounded batches.
  async alarm(): Promise<void> {
    const day = utcDay();

    const minute = Math.floor(
      Date.now() / 60_000,
    );

    for (const prefix of [
      "browser:",
      "ip:",
      "rate:",
    ]) {
      let startAfter: string | undefined;

      while (true) {
        const entries =
          await this.ctx.storage.list<
            DailyCounter | MinuteCounter
          >({
            prefix,
            limit: 100,
            ...(startAfter
              ? { startAfter }
              : {}),
          });

        if (entries.size === 0) {
          break;
        }

        for (const key of entries.keys()) {
          await this.ctx.storage.transaction(
            async (transaction) => {
              const value =
                await transaction.get<
                  DailyCounter | MinuteCounter
                >(key);

              if (!value) {
                return;
              }

              const expired =
                "day" in value
                  ? value.day !== day
                  : value.minute < minute;

              if (expired) {
                await transaction.delete(key);
              }
            },
          );

          startAfter = key;
        }

        if (entries.size < 100) {
          break;
        }
      }
    }

    await this.ctx.storage.setAlarm(
      Date.now() + 60 * 60 * 1000,
    );
  }
}