import React, { useEffect, useState } from 'react';
import { RiBookShelfLine, RiDiscordLine, RiRssLine } from 'react-icons/ri';
import { PiSparkle } from 'react-icons/pi';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { useCustomOPDSStore } from '@/store/customOPDSStore';
import { useABSServerStore } from '@/store/absServerStore';
import { saveSysSettings } from '@/helpers/settings';
import { CatalogManager } from '@/app/opds/components/CatalogManager';
import ABSForm from './integrations/ABSForm';
import AIServices from './AIServices';
import AIServicesRow from './AIServicesRow';
import { BoxedList, NavigationRow, SectionTitle, SettingsSwitchRow } from './primitives';

type SubPage = 'opds' | 'audiobookshelf' | 'ai-services' | null;

/** Android local-first integrations: only local-independent content sources and custom AI remain. */
const IntegrationsPanel: React.FC = () => {
  const _ = useTranslation();
  const { envConfig, appService } = useEnv();
  const { settings, requestedSubPage, setRequestedSubPage } = useSettingsStore();
  const opdsCatalogs = useCustomOPDSStore((s) => s.catalogs);
  const opdsCount = opdsCatalogs.filter((c) => !c.deletedAt).length;
  const absServers = useABSServerStore((s) => s.servers);
  const absCount = absServers.filter((s) => !s.deletedAt).length;
  const [subPage, setSubPage] = useState<SubPage>(null);

  useEffect(() => {
    void useCustomOPDSStore.getState().loadCustomOPDSCatalogs(envConfig);
    void useABSServerStore.getState().loadABSServers(envConfig);
  }, [envConfig]);

  useEffect(() => {
    if (!requestedSubPage) return;
    if (requestedSubPage === 'opds' || requestedSubPage === 'audiobookshelf') {
      setSubPage(requestedSubPage);
    }
    setRequestedSubPage(null);
  }, [requestedSubPage, setRequestedSubPage]);

  if (subPage === 'ai-services') {
    return <AIServices parentLabel={_('Integrations')} onBack={() => setSubPage(null)} />;
  }
  if (subPage === 'opds') {
    return (
      <div className='my-4 w-full'>
        <SectionTitle className='mb-2'>{_('OPDS Catalogs')}</SectionTitle>
        <CatalogManager inSubPage />
      </div>
    );
  }
  if (subPage === 'audiobookshelf') {
    return (
      <div className='my-4 w-full'>
        <ABSForm onBack={() => setSubPage(null)} />
      </div>
    );
  }

  const toggleDiscordPresence = () => {
    void saveSysSettings(envConfig, 'discordRichPresenceEnabled', !settings.discordRichPresenceEnabled);
  };

  return (
    <div className='my-4 w-full space-y-6'>
      <div className='w-full px-4'>
        <h2 className='text-lg font-semibold tracking-tight'>{_('Integrations')}</h2>
      </div>

      <div className='w-full'>
        <SectionTitle className='mb-2'>{_('Content Sources')}</SectionTitle>
        <div className='card eink-bordered border-base-200 bg-base-100 overflow-hidden border'>
          <div className='divide-base-200 divide-y'>
            <NavigationRow
              icon={RiRssLine}
              title={_('OPDS Catalogs')}
              status={opdsCount > 0 ? _('{{count}} catalog', { count: opdsCount }) : _('No catalogs')}
              onClick={() => setSubPage('opds')}
            />
            <NavigationRow
              icon={RiBookShelfLine}
              title={_('Audiobookshelf')}
              status={absCount > 0 ? _('{{count}} server', { count: absCount }) : _('No servers')}
              onClick={() => setSubPage('audiobookshelf')}
            />
          </div>
        </div>
      </div>

      <BoxedList title={_('AI')}>
        <AIServicesRow icon={PiSparkle} onOpen={() => setSubPage('ai-services')} />
      </BoxedList>

      {appService?.isDesktopApp && (
        <div className='w-full'>
          <SectionTitle className='mb-2'>{_('Discord')}</SectionTitle>
          <div className='card eink-bordered border-base-200 bg-base-100 overflow-hidden border'>
            <div className='divide-base-200 divide-y'>
              <SettingsSwitchRow
                icon={RiDiscordLine}
                title={_('Show on Discord')}
                description={_("Display what I'm reading on Discord")}
                checked={settings.discordRichPresenceEnabled}
                onChange={toggleDiscordPresence}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default IntegrationsPanel;
