import { Text } from '@mantine/core';
import { Navigate } from 'react-router-dom';
import { searchedTraceId } from '../../core/traceql';
import { PageHeader } from '../../ui/PageHeader';
import { useUrlState } from '../../ui/useUrlState';

export function SearchPage() {
  const query = useUrlState().get('q', '');
  const traceId = searchedTraceId(query);
  // A trace ID opens its trace; the trace page says so when Tempo has no such trace.
  if (traceId !== undefined) return <Navigate to={`/apm/traces/${traceId}`} replace />;
  return (
    <>
      <PageHeader title="Search" crumbs={[{ label: 'Search', to: '/search' }]} />
      <div className="page-body">
        <div className="panel panel-padded">
          <Text className="mono" size="md" fw={600} mb={6}>
            {query}
          </Text>
          <Text size="sm">This is not a trace ID. A trace ID has 32 characters, each 0 to 9 or a to f.</Text>
        </div>
      </div>
    </>
  );
}
