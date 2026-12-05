import type * as React from 'react';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'lg-panel': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        radius?: string | number;
        tone?: 'light' | 'dark';
        blur?: string | number;
        refraction?: string | number;
        bezel?: string | number;
        curvature?: string | number;
        ior?: string | number;
        chroma?: string | number;
        specular?: string | number;
        'specular-width'?: string | number;
        'light-angle'?: string | number;
        backdrop?: string;
      };
      'lg-navbar': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        tone?: 'light' | 'dark';
        radius?: string | number;
        blur?: string | number;
        refraction?: string | number;
        chroma?: string | number;
        backdrop?: string;
      };
      'lg-dock': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        radius?: string | number;
        tone?: 'light' | 'dark';
      };
      'lg-switch': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        checked?: boolean;
        disabled?: boolean;
      };
      'lg-slider': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        min?: string | number;
        max?: string | number;
        step?: string | number;
        value?: string | number;
        label?: string;
      };
      'lg-segmented': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        value?: string;
        label?: string;
      };
      'lg-button': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        tone?: 'light' | 'dark' | 'tinted';
        radius?: string | number;
        refraction?: string | number;
      };
      'lg-toast': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        icon?: string;
        tone?: 'light' | 'dark';
      };
    }
  }
}
