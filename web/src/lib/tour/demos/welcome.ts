import type { TourStep } from '../../store/tour.svelte';
import { t, tp } from '../../i18n';
import { uiStore } from '../../store';
import { authStore } from '../../store/auth.svelte';
import { PRO } from '../pro-helpers';
import { requestTutorial, TUTORIALS_PATH, UI_NAMES } from '../demo-helpers';

export function buildWelcome(): TourStep[] {
  const phone = uiStore.isMobile;
  const pro = uiStore.appMode === 'pro';
  const name = authStore.account?.name?.split(' ')[0]?.trim();
  return [
    {
      id: 'hello',
      target: 'none',
      title: name ? tp('demo.welcome.helloNamed', { name }) : t('demo.welcome.hello'),
      description: tp('demo.welcome.helloDesc', { path: TUTORIALS_PATH() }),
      position: 'center',
    },
    {
      id: 'modes',
      target: phone ? '[data-tour="mode-toggle-phone"]' : '[data-tour="mode-toggle"]',
      title: t('demo.welcome.modesTitle'),
      description: tp(phone ? 'demo.welcome.modesDescPhone' : 'demo.welcome.modesDesc', UI_NAMES()),
      position: phone ? 'bottom' : 'right',
    },
    {
      id: 'ribbon',
      target: pro ? (phone ? '.pro-mobile-toolbar' : PRO.stages) : '[data-testid="ribbon"]',
      title: t(pro ? 'demo.welcome.stagesTitle' : 'demo.welcome.ribbonTitle'),
      description: tp(pro ? 'demo.welcome.stagesDesc' : 'demo.welcome.ribbonDesc', UI_NAMES()),
      position: 'bottom',
    },
    ...(pro && !phone ? [{
      id: 'search',
      target: PRO.search,
      title: t('demo.welcome.searchTitle'),
      description: t('demo.welcome.searchDesc'),
      position: 'left' as const,
    }] : []),
    {
      id: 'file',
      target: phone ? (pro ? '[data-testid="pmt-file"]' : '[data-testid="hdr-project"]') : '[data-testid="tb-file"]',
      title: t('demo.welcome.fileTitle'),
      description: t('demo.welcome.fileDesc'),
      position: 'bottom',
    },
    {
      id: 'corner',
      target: '[data-tour="header-actions"]',
      title: t('demo.welcome.cornerTitle'),
      description: phone ? t('demo.welcome.cornerDescPhone') : tp('demo.welcome.cornerDesc', { contact: t('appShell.feedbackShort') }),
      position: 'bottom',
    },
    {
      id: 'done',
      target: 'none',
      title: t('demo.welcome.doneTitle'),
      description: tp(phone ? 'demo.welcome.doneDescPhone' : 'demo.welcome.doneDesc', { first: t('demo.basics2d.title'), pro: t('demo.proTour.title') }),
      position: 'center',
      multiAction: [
        { label: t('demo.basics2d.title'), action: () => requestTutorial('basics-2d'), advanceAfter: false },
        ...(phone ? [] : [{ label: t('demo.proTour.title'), action: () => requestTutorial('pro-tour'), advanceAfter: false }]),
      ],
    },
  ];
}
