import React, { useEffect, useState } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import {
  ensureCustomTranslatorsLoaded,
  useCustomTranslatorStore,
} from '@/store/customTranslatorStore';
import { isCustomTranslatorAllowed } from '@/utils/access';
import { getTargetLang } from '@/utils/misc';
import { BoxedList, NavigationRow, Tips } from './primitives';
import AddButton from './AddButton';
import CustomTranslatorEditor from './CustomTranslatorEditor';
import SubPageHeader from './SubPageHeader';

// undefined: the list; null: a new service; a string: that service.
type Editing = string | null | undefined;

/**
 * The AI services that features ask: Readest Cloud's, which comes with an
 * account and answers the Context Dictionary and X-Ray, and the reader's own,
 * which translate too. Their own are premium, and are stored and synced as
 * custom translators, which they were before they had this page.
 */
const AIServices: React.FC<{ parentLabel: string; onBack: () => void }> = ({
  parentLabel,
  onBack,
}) => {
  const _ = useTranslation();
  const { envConfig } = useEnv();
  const allowed = isCustomTranslatorAllowed(null);
  const [editing, setEditing] = useState<Editing>(undefined);
  const services = useCustomTranslatorStore((s) => s.translators).filter(
    (t) => allowed && !t.deletedAt && t.type !== 'deepl',
  );

  useEffect(() => {
    ensureCustomTranslatorsLoaded(envConfig);
  }, [envConfig]);

  if (editing !== undefined) {
    return (
      <CustomTranslatorEditor
        key={editing ?? 'new'}
        translator={services.find((s) => s.id === editing)}
        parentLabel={_('AI Services')}
        targetLang={getTargetLang()}
        onBack={() => setEditing(undefined)}
      />
    );
  }

  return (
    <div className='my-4 w-full space-y-6'>
      <SubPageHeader
        parentLabel={parentLabel}
        currentLabel={_('AI Services')}
        description={_(
          'Set up AI models with your own API key once, and use them for translation, Context Dictionary and X-Ray',
        )}
        onBack={onBack}
      />
      <div className='space-y-2'>
        {services.length > 0 && (
          <BoxedList>
            {services.map((s) => (
              <NavigationRow
                key={s.id}
                title={s.name}
                status={[
                  s.type === 'apple-intelligence' ? _('On-Device') : s.model,
                  s.disabled ? _('Disabled') : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onClick={() => setEditing(s.id)}
              />
            ))}
          </BoxedList>
        )}
        {allowed && (
          <div className='grid grid-cols-1'>
            <AddButton label={_('Add AI Service')} onClick={() => setEditing(null)} />
          </div>
        )}
      </div>
      <Tips>
        <li>
          {_('To use your own service for Context Dictionary or X-Ray, choose it in Dictionaries')}
        </li>
        <li>
          {_('To translate with a service, choose it as the Translation Service in Language')}
        </li>
      </Tips>
    </div>
  );
};

export default AIServices;
