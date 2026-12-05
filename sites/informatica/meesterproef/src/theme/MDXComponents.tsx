import LesTabs, {
  LesDoel,
  LesLeerdoel,
  LesReeks,
  LesStap,
  LesStappen,
  LesTab,
  LesVeld,
  LesVoorbeeld,
} from '@coderius/shared/components/LesTabs';
import MDXComponents from '@theme-original/MDXComponents';

// De tabbladen van een pagina: de remark-stap zet elke ##-sectie in een
// <LesTab>, zodat geen pagina van de meesterproef hoeft te scrollen.
export default {
  ...MDXComponents,
  LesTabs,
  LesTab,
  LesStappen,
  LesStap,
  LesLeerdoel,
  LesVoorbeeld,
  LesVeld,
  LesDoel,
  LesReeks,
};
