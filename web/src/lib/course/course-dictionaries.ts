import { registerFeatureDictionaries } from '../i18n/store.svelte';
import { stepsEs, stepsEn, stepsPt } from '../i18n/locales/steps';
import stepsDe from '../i18n/locales/steps/de';
import stepsFr from '../i18n/locales/steps/fr';
import stepsTr from '../i18n/locales/steps/tr';
import stepsHu from '../i18n/locales/steps/hu';
import stepsIt from '../i18n/locales/steps/it';
import stepsZh from '../i18n/locales/steps/zh';
import stepsNl from '../i18n/locales/steps/nl';
import stepsRu from '../i18n/locales/steps/ru';
import stepsId from '../i18n/locales/steps/id';
import stepsJa from '../i18n/locales/steps/ja';
import stepsVi from '../i18n/locales/steps/vi';
import stepsKo from '../i18n/locales/steps/ko';
import stepsPl from '../i18n/locales/steps/pl';

registerFeatureDictionaries({ es: stepsEs, en: stepsEn, pt: stepsPt, de: stepsDe, fr: stepsFr, tr: stepsTr, hu: stepsHu, it: stepsIt, zh: stepsZh, nl: stepsNl, ru: stepsRu, id: stepsId, ja: stepsJa, vi: stepsVi, ko: stepsKo, pl: stepsPl });
