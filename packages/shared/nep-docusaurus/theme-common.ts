const stand = { themeConfig: {} as Record<string, unknown> };
export const zetThemeConfig = (themeConfig: Record<string, unknown>) => {
  stand.themeConfig = themeConfig;
};
export const useThemeConfig = () => stand.themeConfig;
export const ThemeClassNames = { layout: { footer: { container: 'theme-layout-footer' } } };
