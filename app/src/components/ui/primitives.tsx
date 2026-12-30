
import styled, { css, keyframes } from "styled-components";

type ButtonVariant = "primary" | "secondary" | "ghost";

export const Button = styled.button<{
  $variant?: ButtonVariant;
}>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;

  min-height: 38px;
  padding: 8px 16px;

  border: 1px solid transparent;
  border-radius: ${({ theme }) => theme.radius.md};

  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;

  transition: ${({ theme }) => theme.transition};

  ${({ theme, $variant = "primary" }) => {
    switch ($variant) {
      case "secondary":
        return css`
          background: ${theme.colors.surface};
          color: ${theme.colors.text};
          border-color: ${theme.colors.border};

          &:hover:not(:disabled) {
            background: ${theme.colors.surfaceHover};
            border-color: ${theme.colors.borderStrong};
          }
        `;

      case "ghost":
        return css`
          background: transparent;
          color: ${theme.colors.textSecondary};

          &:hover:not(:disabled) {
            background: ${theme.colors.surfaceHover};
            color: ${theme.colors.text};
          }
        `;

      default:
        return css`
          background: ${theme.colors.accent};
          color: ${theme.colors.accentContrast};

          &:hover:not(:disabled) {
            background: ${theme.colors.accentHover};
          }
        `;
    }
  }}

  &:disabled {
    opacity: 0.45;
  }

  svg {
    flex-shrink: 0;
  }
`;

export const Card = styled.section`
  min-width: 0;
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.lg};
`;

export const CardHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px;
  border-bottom: 1px solid
    ${({ theme }) => theme.colors.border};
`;

export const CardBody = styled.div`
  padding: 20px;
`;

export const SectionTitle = styled.h2`
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.2px;
`;

export const MutedText = styled.p`
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 13px;
`;

type BadgeTone =
  | "critical"
  | "warning"
  | "success"
  | "info"
  | "neutral";

export const Badge = styled.span<{
  $tone?: BadgeTone;
}>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  width: fit-content;

  padding: 3px 8px;
  border-radius: 4px;

  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;

  ${({ theme, $tone = "neutral" }) => {
    const colors = theme.colors;

    const palette = {
      critical: [
        colors.critical,
        colors.criticalBackground,
      ],
      warning: [
        colors.warning,
        colors.warningBackground,
      ],
      success: [
        colors.success,
        colors.successBackground,
      ],
      info: [
        colors.info,
        colors.infoBackground,
      ],
      neutral: [
        colors.textSecondary,
        colors.surfaceRaised,
      ],
    };

    const [foreground, background] = palette[$tone];

    return css`
      color: ${foreground};
      background: ${background};
    `;
  }}
`;

export const StatusDot = styled.span<{
  $color?: string;
}>`
  display: inline-block;
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 50%;

  background: ${({ theme, $color }) =>
    $color ?? theme.colors.success};
`;

const spin = keyframes`
  to {
    transform: rotate(360deg);
  }
`;

export const Spinner = styled.span.attrs({
  role: "status",
  "aria-label": "Loading",
})`
  display: inline-block;
  width: 18px;
  height: 18px;

  border: 2px solid ${({ theme }) => theme.colors.border};
  border-top-color: ${({ theme }) => theme.colors.accent};
  border-radius: 50%;

  animation: ${spin} 0.8s linear infinite;
`;

export const ErrorNotice = styled.div.attrs({
  role: "alert",
})`
  padding: 12px 16px;

  color: ${({ theme }) => theme.colors.critical};
  background: ${({ theme }) =>
    theme.colors.criticalBackground};

  border: 1px solid ${({ theme }) => theme.colors.critical};
  border-radius: ${({ theme }) => theme.radius.md};

  font-size: 13px;
`;

export const TextArea = styled.textarea`
  width: 100%;
  min-height: 100px;
  resize: vertical;
  padding: 12px;

  color: ${({ theme }) => theme.colors.text};
  background: ${({ theme }) => theme.colors.background};

  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};

  line-height: 1.6;
  transition: ${({ theme }) => theme.transition};

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }

  &:focus {
    border-color: ${({ theme }) => theme.colors.accent};
  }

  &:disabled {
    opacity: 0.6;
  }
`;
