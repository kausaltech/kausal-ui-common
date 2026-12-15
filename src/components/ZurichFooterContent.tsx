'use client';

import styled from '@emotion/styled';

import type { StzhLocaleComponent } from '@oiz/stzh-components';
import { StzhFooter, StzhLink } from '@oiz/stzh-components-react';
import de from '@oiz/stzh-components/dist/stzh-components/assets/i18n/de.json';
import en from '@oiz/stzh-components/dist/stzh-components/assets/i18n/en.json';
import fr from '@oiz/stzh-components/dist/stzh-components/assets/i18n/fr.json';
import it from '@oiz/stzh-components/dist/stzh-components/assets/i18n/it.json';
import { useLocale } from 'next-intl';

// Older theme bundles still ship the light v2 footer CSS and lack the v5 tokens.
const Footer = styled(StzhFooter)`
  --stzh-color-white70op: rgb(255 255 255 / 70%);

  /* The unlayered v2 stylesheet takes precedence over the UI style layer. */
  .stzh-footer {
    background-color: var(--stzh-footer-background-color, #070030) !important;
    padding: 0 !important;
  }
`;

const translations = { de, en, fr, it };

export default function ZurichFooterContent() {
  const language = useLocale().split('-')[0];
  const locale = language === 'en' || language === 'fr' || language === 'it' ? language : 'de';
  const { footer, $globals, $formats, $formatsIso, $formatsLegacy } = translations[locale];
  // Pass translations directly so the custom elements need no global asset loader.
  const localization = {
    $locale: locale,
    $globals,
    $formats,
    $formatsIso,
    $formatsLegacy,
  } as StzhLocaleComponent;
  const links = [
    [footer.legalNoticeText, footer.legalNoticeUrl, 'Legal notice'],
    [footer.imprintText, 'netto-null-cockpit-impressum', 'Imprint'],
    [footer.accessibilityText, footer.accessibilityUrl, 'Accessibility'],
  ];

  return (
    <Footer localization={{ ...localization, ...footer }}>
      {links.map(([label, path, analyticsId]) => (
        <StzhLink
          key={analyticsId}
          slot="link"
          href={`https://www.stadt-zuerich.ch/${path}`}
          target="_blank"
          analyticsId={analyticsId}
          localization={{ ...localization, ...$globals }}
        >
          {label}
        </StzhLink>
      ))}
    </Footer>
  );
}
