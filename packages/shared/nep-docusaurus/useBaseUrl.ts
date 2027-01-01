import useDocusaurusContext from './context';

export default function useBaseUrl(pad: string): string {
  return `${useDocusaurusContext().siteConfig.baseUrl}${pad.replace(/^\//, '')}`;
}
