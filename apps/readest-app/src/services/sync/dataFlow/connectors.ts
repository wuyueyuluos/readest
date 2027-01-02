import type { EnvConfigType } from '@/services/environment';
import type { ABSServer } from '@/types/audiobookshelf';
import type { OPDSCatalog } from '@/types/opds';
import type { SystemSettings } from '@/types/settings';
import { getAPIBaseUrl, isTauriAppPlatform } from '@/services/environment';
import { createAbsClient } from '@/services/audiobookshelf/createClient';
import { isLocalSendEnabled } from '@/services/localsend/devicePrefs';
import { checkCatalogFeed } from '@/services/opds/feedChecker';
import { isInboxDrainEnabled } from '@/services/send/devicePrefs';
import { useLocalSendStore } from '@/store/localsendStore';
import { fetchWithAuth } from '@/utils/fetch';
import { stubTranslation as _ } from '@/utils/misc';
import { recordConnectionCheck } from './log';
import type { ConnectionCheck, ConnectorId, FlowKind } from './types';

export interface FlowConnector {
  id: ConnectorId;
  title: string;
  sources: FlowKind[];
  sinks: FlowKind[];
  check: () => Promise<ConnectionCheck>;
}

export interface ConnectorContext {
  settings: SystemSettings;
  signedIn: boolean;
  envConfig: EnvConfigType;
  absServers: ABSServer[];
  opdsCatalogs: OPDSCatalog[];
}

const passes = (ok: boolean) => ({ ok, message: ok ? undefined : _('Server unreachable') });

/** Integrations retained in the Android app: Audiobookshelf, OPDS and local send tools. */
export const getFlowConnectors = (ctx: ConnectorContext): FlowConnector[] => {
  const connectors: FlowConnector[] = [];
  const servers = ctx.absServers.filter((server) => !server.deletedAt && !server.disabled);
  if (servers.length > 0) {
    connectors.push({
      id: 'audiobookshelf',
      title: _('Audiobookshelf'),
      sources: ['books', 'progress'],
      sinks: ['progress'],
      check: async () => {
        const appService = await ctx.envConfig.getAppService();
        await Promise.all(servers.map((server) => createAbsClient(appService, server).getMe()));
        return { ok: true };
      },
    });
  }

  const catalogs = ctx.opdsCatalogs.filter((catalog) => !catalog.deletedAt && !catalog.disabled);
  if (catalogs.length > 0) {
    connectors.push({
      id: 'opds',
      title: _('OPDS Catalogs'),
      sources: ['books'],
      sinks: [],
      check: async () => passes((await Promise.all(catalogs.map(checkCatalogFeed))).every(Boolean)),
    });
  }

  if (ctx.signedIn && isInboxDrainEnabled()) {
    connectors.push({
      id: 'send',
      title: _('Send to Readest'),
      sources: ['books'],
      sinks: [],
      check: async () => {
        await fetchWithAuth(`${getAPIBaseUrl()}/send/inbox`, { method: 'GET' });
        return { ok: true };
      },
    });
  }

  if (isTauriAppPlatform() && isLocalSendEnabled()) {
    connectors.push({
      id: 'localsend',
      title: _('Nearby BookDrop'),
      sources: ['books'],
      sinks: ['books'],
      check: async () => ({
        ok: !!useLocalSendStore.getState().status?.running,
        message: useLocalSendStore.getState().status?.running ? undefined : _('Not running'),
      }),
    });
  }

  return connectors.filter((connector) => connector.sources.length > 0 || connector.sinks.length > 0);
};

export const runConnectionCheck = async (connector: FlowConnector) => {
  try {
    recordConnectionCheck(connector.id, await connector.check());
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    recordConnectionCheck(connector.id, { ok: false, message });
  }
};
