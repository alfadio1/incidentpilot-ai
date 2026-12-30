
export const theme = {
  colors: {
    background: "#151719",
    sidebar: "#191C1E",
    surface: "#1E2225",
    surfaceRaised: "#252A2E",
    surfaceHover: "#2A3034",

    border: "#343B40",
    borderStrong: "#495157",

    accent: "#C9956B",
    accentHover: "#D9AA85",
    accentMuted: "#342A24",
    accentContrast: "#151719",

    text: "#E9E7E2",
    textSecondary: "#AAB2B5",
    textMuted: "#929B9F",

    critical: "#E28C83",
    criticalBackground: "#352527",

    warning: "#D9B66F",
    warningBackground: "#352F23",

    success: "#82B69C",
    successBackground: "#23342D",

    info: "#91ADBE",
    infoBackground: "#253239",
  },

  typography: {
    fontFamily:
      '"Inter", "Segoe UI", system-ui, sans-serif',

    monoFamily:
      '"Cascadia Code", "Consolas", monospace',

    size: {
      xs: "11px",
      sm: "13px",
      md: "14px",
      lg: "16px",
      xl: "20px",
      xxl: "28px",
    },
  },

  spacing: {
    xs: "4px",
    sm: "8px",
    md: "12px",
    lg: "16px",
    xl: "24px",
    xxl: "32px",
    xxxl: "48px",
  },

  radius: {
    sm: "4px",
    md: "6px",
    lg: "8px",
  },

  layout: {
    sidebarWidth: "232px",
    headerHeight: "60px",
    contentMaxWidth: "1440px",
  },

  breakpoint: {
    mobile: "640px",
    tablet: "960px",
    desktop: "1280px",
  },

  transition: "160ms ease",
} as const;

export type AppTheme = typeof theme;
