import type { ReactNode } from 'react';
import type { InfoPageKind } from './InfoPages.js';
import { CAPABILITIES } from '../marketing/content.js';
import { MarketingChrome, MarketingHome } from '../marketing/Website.js';

export const LANDING_HIGHLIGHTS = CAPABILITIES;

interface WebsiteChromeProps {
  activePath: '/' | '/features' | '/help' | '/faq';
  isSignedIn?: boolean;
  onNavigate: (path: string) => void;
  onOpenWorkspace: () => void;
  onSignIn: () => void;
  onSignUp: () => void;
  children: ReactNode;
}

export function WebsiteChrome({ activePath, children, ...actions }: WebsiteChromeProps) {
  return <MarketingChrome path={activePath} {...actions}>{children}</MarketingChrome>;
}

interface LandingPageProps {
  isSignedIn?: boolean;
  onNavigate?: (path: string) => void;
  onOpenWorkspace?: () => void;
  onSignIn: () => void;
  onSignUp: () => void;
  onOpenInfo: (page: InfoPageKind) => void;
}

export function LandingPage(props: LandingPageProps) {
  return <MarketingChrome path="/" {...props}><MarketingHome {...props} /></MarketingChrome>;
}
