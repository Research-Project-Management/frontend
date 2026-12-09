'use client';

import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { Blocks } from 'lucide-react';
import { useIntegrations } from '../../hooks/use-integrations';
import { IntegrationCard } from './IntegrationCard';
import { IntegrationDetailView } from './IntegrationDetailView';
import {
  ExperimentSdkDetailView,
  ExperimentSdkIntegrationCard,
} from './ExperimentSdkIntegrationSection';
import { PageLayout, PageContent } from '@/shared/components/layout/PageLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Skeleton } from '@/shared/components/ui/skeleton';

const EXPERIMENT_SDK_PROVIDER = 'experiment-sdk';

export function IntegrationsHub() {
  const searchParams = useSearchParams();
  const providerParam = searchParams.get('provider');
  const [selectedProvider, setSelectedProvider] = useState<string | null>(providerParam);

  useEffect(() => {
    if (providerParam) {
      setSelectedProvider(providerParam);
    }
  }, [providerParam]);

  const {
    integrations,
    isLoading,
    connect,
    isConnecting,
    disconnect,
  } = useIntegrations();

  const selectedItem =
    selectedProvider && selectedProvider !== EXPERIMENT_SDK_PROVIDER
      ? integrations.find((i) => i.provider === selectedProvider)
      : null;

  const handleConfigure = React.useCallback((clickedItem: { provider: string }) => {
    setSelectedProvider(clickedItem.provider);
  }, []);

  const handleConfigureSdk = React.useCallback(() => {
    setSelectedProvider(EXPERIMENT_SDK_PROVIDER);
  }, []);

  const handleBack = React.useCallback(() => {
    setSelectedProvider(null);
  }, []);

  return (
    <PageLayout>
      <PageHeader title="Integrations" icon={Blocks} />

      {selectedProvider === EXPERIMENT_SDK_PROVIDER ? (
        <PageContent maxWidth="full" noPadding>
          <ExperimentSdkDetailView onBack={handleBack} />
        </PageContent>
      ) : selectedItem ? (
        <PageContent maxWidth="full" noPadding>
          <IntegrationDetailView
            item={selectedItem}
            onBack={handleBack}
            onConnect={connect}
            onDisconnect={disconnect}
            isConnecting={isConnecting}
          />
        </PageContent>
      ) : (
        <PageContent maxWidth="lg">
          <div className="space-y-4">
            {/* List of Integration Cards (Rows) */}
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((n) => (
                  <Skeleton
                    key={n}
                    className="h-18 rounded-lg w-full"
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {integrations.map((item) => (
                  <IntegrationCard
                    key={item.provider}
                    item={item}
                    onConfigure={handleConfigure}
                  />
                ))}
                <ExperimentSdkIntegrationCard onConfigure={handleConfigureSdk} />
              </div>
            )}
          </div>
        </PageContent>
      )}
    </PageLayout>
  );
}

export default IntegrationsHub;
