
import { useState, type ReactNode } from "react";

import {
  Activity,
  LayoutGrid,
  Radar,
  ClipboardCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Cloud,
  FlaskConical,
} from "lucide-react";

import styled from "styled-components";

import { StatusDot } from "../ui/primitives";

export type WorkspacePage =
  | "scenarios"
  | "investigation"
  | "results";

interface AppShellProps {
  children: ReactNode;
  page: WorkspacePage;
  hasSession: boolean;
  hasResults: boolean;
  onNavigate: (page: WorkspacePage) => void;
}

const Shell = styled.div<{
  $collapsed: boolean;
}>`
  --sidebar-width: ${({ theme, $collapsed }) =>
    $collapsed ? "64px" : theme.layout.sidebarWidth};

  min-height: 100vh;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.tablet}) {
    --sidebar-width: 0px;
  }
`;

const Sidebar = styled.aside<{
  $mobileOpen: boolean;
}>`
  position: fixed;
  inset: 0 auto 0 0;
  z-index: 40;

  display: flex;
  flex-direction: column;
  width: var(--sidebar-width);

  background: ${({ theme }) => theme.colors.sidebar};
  border-right: 1px solid
    ${({ theme }) => theme.colors.border};

  overflow: hidden;
  transition: width ${({ theme }) => theme.transition};

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.tablet}) {
    width: ${({ theme }) => theme.layout.sidebarWidth};

    transform: translateX(
      ${({ $mobileOpen }) =>
        $mobileOpen ? "0" : "-100%"}
    );

    transition: transform
      ${({ theme }) => theme.transition};
  }
`;

const Brand = styled.div`
  display: flex;
  align-items: center;
  gap: 11px;

  height: ${({ theme }) => theme.layout.headerHeight};
  padding: 0 15px;

  border-bottom: 1px solid
    ${({ theme }) => theme.colors.border};
`;

const BrandIcon = styled.div`
  display: grid;
  place-items: center;

  width: 33px;
  height: 33px;
  flex-shrink: 0;

  background: ${({ theme }) => theme.colors.accent};
  color: ${({ theme }) => theme.colors.accentContrast};
  border-radius: 7px;
`;

const BrandName = styled.div`
  font-size: 14px;
  font-weight: 650;
  letter-spacing: -0.4px;
  white-space: nowrap;
`;

const BrandCaption = styled.div`
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 9px;
  letter-spacing: 1.4px;
  text-transform: uppercase;
  white-space: nowrap;
`;

const Navigation = styled.nav`
  flex: 1;
  padding: 24px 10px;
`;

const NavigationLabel = styled.div`
  padding: 0 10px;
  margin-bottom: 12px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 1.2px;
  text-transform: uppercase;
`;

const NavButton = styled.button<{
  $active: boolean;
  $collapsed: boolean;
}>`
  position: relative;

  display: flex;
  align-items: center;
  justify-content: ${({ $collapsed }) =>
    $collapsed ? "center" : "flex-start"};

  gap: 11px;
  width: 100%;
  min-height: 40px;
  padding: 9px 10px;
  margin-bottom: 4px;

  border: 0;
  border-radius: 5px;

  background: ${({ theme, $active }) =>
    $active ? theme.colors.accentMuted : "transparent"};

  color: ${({ theme, $active }) =>
    $active
      ? theme.colors.accent
      : theme.colors.textSecondary};

  font-size: 13px;
  font-weight: 500;
  text-align: left;
  white-space: nowrap;

  transition: ${({ theme }) => theme.transition};

  &::before {
    content: "";
    position: absolute;
    inset: 8px auto 8px 0;
    width: 2px;
    border-radius: 2px;

    background: ${({ theme, $active }) =>
      $active ? theme.colors.accent : "transparent"};
  }

  &:hover:not(:disabled) {
    background: ${({ theme, $active }) =>
      $active
        ? theme.colors.accentMuted
        : theme.colors.surfaceHover};
  }

  &:disabled {
    opacity: 0.4;
  }

  svg {
    flex-shrink: 0;
  }
`;

const SidebarFooter = styled.div`
  padding: 16px;
  border-top: 1px solid
    ${({ theme }) => theme.colors.border};
`;

const Infrastructure = styled.div`
  display: flex;
  align-items: center;
  gap: 9px;

  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 12px;
  white-space: nowrap;
`;

const FooterCaption = styled.div`
  margin-top: 5px;
  margin-left: 25px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 10px;
  white-space: nowrap;
`;

const Header = styled.header`
  position: sticky;
  top: 0;
  z-index: 20;

  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;

  height: ${({ theme }) => theme.layout.headerHeight};
  margin-left: var(--sidebar-width);
  padding: 0 28px;

  background: ${({ theme }) => theme.colors.background};
  border-bottom: 1px solid
    ${({ theme }) => theme.colors.border};

  transition: margin-left
    ${({ theme }) => theme.transition};

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.mobile}) {
    padding: 0 16px;
  }
`;

const HeaderGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
  min-width: 0;
`;

const IconButton = styled.button`
  display: grid;
  place-items: center;

  width: 32px;
  height: 32px;
  flex-shrink: 0;

  border: 0;
  border-radius: 5px;
  background: transparent;
  color: ${({ theme }) => theme.colors.textMuted};

  &:hover {
    color: ${({ theme }) => theme.colors.text};
    background: ${({ theme }) => theme.colors.surfaceHover};
  }
`;

const DesktopToggle = styled(IconButton)`
  @media (max-width: ${({ theme }) =>
    theme.breakpoint.tablet}) {
    display: none;
  }
`;

const MobileToggle = styled(IconButton)`
  display: none;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.tablet}) {
    display: grid;
  }
`;

const Breadcrumb = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;

  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 12px;
  white-space: nowrap;

  strong {
    color: ${({ theme }) => theme.colors.text};
    font-weight: 500;
  }
`;

const Environment = styled.div`
  display: flex;
  align-items: center;
  gap: 7px;

  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 11px;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.mobile}) {
    display: none;
  }
`;

const Main = styled.main`
  margin-left: var(--sidebar-width);
  padding: 32px;

  transition: margin-left
    ${({ theme }) => theme.transition};

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.mobile}) {
    padding: 20px 16px;
  }
`;

const Content = styled.div`
  max-width: ${({ theme }) =>
    theme.layout.contentMaxWidth};

  margin: 0 auto;
`;

const Overlay = styled.button`
  position: fixed;
  inset: 0;
  z-index: 30;

  border: 0;
  background: rgba(0, 0, 0, 0.55);

  @media (min-width: 961px) {
    display: none;
  }
`;

const MobileClose = styled(IconButton)`
  display: none;
  margin-left: auto;

  @media (max-width: ${({ theme }) =>
    theme.breakpoint.tablet}) {
    display: grid;
  }
`;

const pageLabels: Record<WorkspacePage, string> = {
  scenarios: "Incident library",
  investigation: "Investigation",
  results: "Results",
};

export function AppShell({
  children,
  page,
  hasSession,
  hasResults,
  onNavigate,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const compact = collapsed && !mobileOpen;

  const navigation = [
    {
      id: "scenarios" as const,
      label: "Incident library",
      icon: LayoutGrid,
      disabled: false,
    },
    {
      id: "investigation" as const,
      label: "Investigation",
      icon: Radar,
      disabled: !hasSession,
    },
    {
      id: "results" as const,
      label: "Results",
      icon: ClipboardCheck,
      disabled: !hasResults,
    },
  ];

  function navigate(destination: WorkspacePage) {
    onNavigate(destination);
    setMobileOpen(false);
  }

  return (
    <Shell $collapsed={collapsed}>
      {mobileOpen && (
        <Overlay
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <Sidebar $mobileOpen={mobileOpen}>
        <Brand>
          <BrandIcon>
            <Activity size={20} strokeWidth={2.2} />
          </BrandIcon>

          {!compact && (
            <div>
              <BrandName>IncidentPilot AI</BrandName>
              <BrandCaption>Operations lab</BrandCaption>
            </div>
          )}

          <MobileClose
            aria-label="Close sidebar"
            onClick={() => setMobileOpen(false)}
          >
            <X size={17} />
          </MobileClose>
        </Brand>

        <Navigation aria-label="Main navigation">
          {!compact && (
            <NavigationLabel>Workspace</NavigationLabel>
          )}

          {navigation.map((item) => (
            <NavButton
              key={item.id}
              type="button"
              $active={page === item.id}
              $collapsed={compact}
              disabled={item.disabled}
              title={item.label}
              aria-label={item.label}
              aria-current={
                page === item.id ? "page" : undefined
              }
              onClick={() => navigate(item.id)}
            >
              <item.icon size={17} strokeWidth={1.7} />
              {!compact && item.label}
            </NavButton>
          ))}
        </Navigation>

        <SidebarFooter>
          <Infrastructure>
            <Cloud size={16} strokeWidth={1.7} />
            {!compact && "Cloudflare Workers"}
          </Infrastructure>

          {!compact && (
            <FooterCaption>
              AI-powered simulation
            </FooterCaption>
          )}
        </SidebarFooter>
      </Sidebar>

      <Header>
        <HeaderGroup>
          <DesktopToggle
            aria-label={
              collapsed
                ? "Expand sidebar"
                : "Collapse sidebar"
            }
            onClick={() => setCollapsed((value) => !value)}
          >
            {collapsed ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
          </DesktopToggle>

          <MobileToggle
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={20} />
          </MobileToggle>

          <Breadcrumb>
            <span>Workspace</span>
            <span>/</span>
            <strong>{pageLabels[page]}</strong>
          </Breadcrumb>
        </HeaderGroup>

        <Environment>
          <FlaskConical size={14} />
          Simulation environment
          <StatusDot />
        </Environment>
      </Header>

      <Main>
        <Content>{children}</Content>
      </Main>
    </Shell>
  );
}
