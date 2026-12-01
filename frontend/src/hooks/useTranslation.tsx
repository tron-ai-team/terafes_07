import { useApp } from '../context/AppContext';

export function useTranslation() {
  const { selectedLanguage, setSelectedLanguage, t } = useApp();
  return { lang: selectedLanguage, setLang: setSelectedLanguage, t };
}

export default useTranslation;
