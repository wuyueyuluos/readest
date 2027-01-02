import React, { useEffect, useState } from 'react';
import { MdChevronRight } from 'react-icons/md';
import { PiPlugsConnected, PiSparkle } from 'react-icons/pi';
import { RiHeadphoneLine, RiRssLine, RiSendPlaneLine, RiWifiLine } from 'react-icons/ri';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { useCustomOPDSStore } from '@/store/customOPDSStore';
import { useABSServerStore } from '@/store/absServerStore';
import { useLocalSendStore } from '@/store/localsendStore';
import { CatalogManager } from '@/app/opds/components/CatalogManager';
import {
  getLocalSendAlias,
  isLocalSendEnabled,
  setLocalSendEnabled,
} from '@/services/localsend/devicePrefs';
import { isTauriAppPlatform } from '@/services/environment';
import { eventDispatcher } from '@/utils/event';
import ABSForm from './integrations/ABSForm';
import SendToReadestForm from './integrations/SendToReadestForm';
import LocalSendForm from './integrations/LocalSendForm';
import MCPForm from './integrations/MCPForm';
import AIServices from './AIServices';
import AIServicesRow from './AIServicesRow';
import SubPageHeader from './SubPageHeader';
import { BoxedList, NavigationRow, SectionTitle, SettingLabel } from './primitives';

type SubPage = 'opds' | 'audiobookshelf' | 'send' | 'localsend' | 'ai-services' | 'mcp' | null;

const IntegrationsPanel: React.FC = () => {
  const _ = useTranslation();
  const { envConfig } = useEnv();
  const { requestedSubPage, setRequestedSubPage } = useSettingsStore();
  const opdsCatalogs = useCustomOPDSStore((s) => s.catalogs);
  const absServers = useABSServerStore((s) => s.servers);
  const localSendAlias = useLocalSendStore((s) => s.status?.alias);
  const [subPage, setSubPage] = useState<SubPage>(null);
  const [localSendEnabled, setLocalSendEnabledState] = useState(isLocalSendEnabled);

  const opdsCount = opdsCatalogs.filter((catalog) => !catalog.deletedAt).length;
  const absCount = absServers.filter((server) => !server.deletedAt).length;
  const localSendName = localSendAlias || getLocalSendAlias();
  const localSendStatus = !localSendEnabled
    ? _('Off')
    : localSendName
      ? _('Visible as {{name}}', { name: localSendName })
      : _('On');

  useEffect(() => {
    const onPrefsChanged = () => setLocalSendEnabledState(isLocalSendEnabled());
    eventDispatcher.on('localsend-prefs-changed', onPrefsChanged);
    return () => eventDispatcher.off('localsend-prefs-changed', onPrefsChanged);
  }, []);

  useEffect(() => {
    void useCustomOPDSStore.getState().loadCustomOPDSCatalogs(envConfig);
    void useABSServerStore.getState().loadABSServers(envConfig);
  }, [envConfig]);

  useEffect(() => {
    if (!requestedSubPage) return;
    const allowed: SubPage[] = ['opds', 'audiobookshelf', 'send', 'localsend', 'ai-services', 'mcp'];
    if (allowed.includes(requestedSubPage as SubPage)) {
      setSubPage(requestedSubPage as SubPage);
    }
    setRequestedSubPage(null);
  }, [requestedSubPage, setRequestedSubPage]);

  if (subPage === 'ai-services') {
    return <AIServices parentLabel={_('Integrations')} onBack={() => setSubPage(null)} />;
  }
  if (subPage === 'mcp') return <MCPForm onBack={() => setSubPage(null)} />;
  if (subPage === 'localsend') {
    return (
      <div className='my-4 w-full'>
        <LocalSendForm onBack={() => setSubPage(null)} />
      </div>
    );
  }
  if (subPage === 'opds') {
    return (
      <div className='my-4 w-full'>
        <SubPageHeader
          parentLabel={_('Integrations')}
          currentLabel={_('OPDS Catalogs')}
          description={_('Browse and download books from online catalogs.')}
          onBack={() => setSubPage(null)}
        />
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
  if (subPage === 'send') {
    return (
      <div className='my-4 w-full'>
        <SendToReadestForm onBack={() => setSubPage(null)} />
      </div>
    );
  }

  const toggleLocalSend = () => {
    setLocalSendEnabled(!localSendEnabled);
    eventDispatcher.dispatch('localsend-prefs-changed', {});
  };

  return (
    <div className='my-4 w-full space-y-6'>
      <div className='w-full px-4'>
        <h2 className='mb-1.5 text-lg font-semibold tracking-tight'>{_('Integrations')}</h2>
        <p className='text-base-content/70 text-sm leading-relaxed'>
          {_('Connect Readest to content sources and local services.')}
        </p>
      </div>

      {isTauriAppPlatform() && (
        <div className='w-full' data-setting-id='settings.integrations.localsend'>
          <SectionTitle className='mb-2'>{_('Local Network')}</SectionTitle>
          <div className='card eink-bordered border-base-200 bg-base-100 overflow-hidden border'>
            <div className='flex w-full items-center gap-3 px-4 py-3'>
              <button
                type='button'
                onClick={() => setSubPage('localsend')}
                className='flex min-w-0 flex-1 items-center gap-3 text-start'
              >
                <span className='bg-base-200 text-base-content/70 flex h-9 w-9 shrink-0 items-center justify-center rounded-full'>
                  <RiWifiLine className='h-5 w-5' />
                </span>
                <span className='flex min-w-0 flex-1 flex-col gap-0.5'>
                  <SettingLabel>{_('Nearby BookDrop')}</SettingLabel>
                  <span className='text-base-content/65 truncate text-[0.85em]'>{localSendStatus}</span>
                </span>
                <MdChevronRight className='text-base-content/50 h-5 w-5 shrink-0' />
              </button>
              <input
                type='checkbox'
                className='toggle shrink-0'
                checked={localSendEnabled}
                onChange={toggleLocalSend}
                aria-label={_('Enable Nearby BookDrop')}
              />
            </div>
          </div>
        </div>
      )}

      <div className='w-full' data-setting-id='settings.integrations.catalogs'>
        <SectionTitle className='mb-2'>{_('Content Sources')}</SectionTitle>
        <div className='card eink-bordered border-base-200 bg-base-100 overflow-hidden border'>
          <div className='divide-base-200 divide-y'>
            <IntegrationRow
              icon={RiRssLine}
              title={_('OPDS Catalogs')}
              status={opdsCount > 0 ? _('{{count}} catalog', { count: opdsCount }) : _('No catalogs')}
              onClick={() => setSubPage('opds')}
            />
            <IntegrationRow
              icon={RiHeadphoneLine}
              title={_('Audiobookshelf')}
              status={absCount > 0 ? _('{{count}} server', { count: absCount }) : _('No servers')}
              onClick={() => setSubPage('audiobookshelf')}
            />
            <IntegrationRow
              icon={RiSendPlaneLine}
              title={_('Send to Readest')}
              status={_('Email books to your library')}
              onClick={() => setSubPage('send')}
            />
          </div>
        </div>
      </div>

      <BoxedList title={_('AI')} data-setting-id='settings.integrations.aiServices'>
        <AIServicesRow icon={PiSparkle} onOpen={() => setSubPage('ai-services')} />
        <NavigationRow
          icon={PiPlugsConnected}
          title={_('MCP Server')}
          status={_('Let AI apps read your library, highlights and notes')}
          data-setting-id='settings.integrations.mcp'
          onClick={() => setSubPage('mcp')}
        />
      </BoxedList>
    </div>
  );
};

interface IntegrationRowProps {
  icon: React.ElementType;
  title: string;
  status: string;
  onClick: () => void;
}

const IntegrationRow: React.FC<IntegrationRowProps> = ({ icon: Icon, title, status, onClick }) => (
  <button
    type='button'
    onClick={onClick}
    className='group flex w-full items-center gap-3 px-4 py-3 text-start transition-colors duration-150'
  >
    <span className='bg-base-200 text-base-content/70 flex h-9 w-9 shrink-0 items-center justify-center rounded-full'>
      <Icon className='h-5 w-5' />
    </span>
    <span className='flex min-w-0 flex-1 flex-col gap-0.5'>
      <SettingLabel>{title}</SettingLabel>
      <span className='text-base-content/65 truncate text-[0.85em]'>{status}</span>
    </span>
    <MdChevronRight className='text-base-content/50 h-5 w-5 shrink-0 rtl:-scale-x-100' />
  </button>
);

export default IntegrationsPanel;
