'use client';

import type { SVGProps } from 'react';

import type { IconName } from '@kausal/themes/icons';

import { useTheme } from '@common/themes';
import { getThemeStaticPath } from '@common/themes/theme';

export type ThemeIconProps = Omit<SVGProps<SVGUseElement>, 'name' | 'href' | 'xlinkHref'> & {
  name?: IconName;
  alt?: string;
};

export default function ThemeIcon({
  name = 'circle-outline',
  color = 'inherit',
  width = '1em',
  height = '1em',
  className = '',
  alt,
  ...rest
}: ThemeIconProps) {
  const theme = useTheme();
  const sprite = getThemeStaticPath(theme.iconSpriteFile);

  return (
    <svg
      className={`icon ${className}`}
      style={{ width, height }}
      aria-hidden={!alt}
      focusable={alt ? 'true' : 'false'}
    >
      {alt && <title>{alt}</title>}
      <use href={`${sprite}#${name}`} color={color} fill={color} {...rest} />
    </svg>
  );
}
