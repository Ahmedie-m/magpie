// Ctrl/Cmd+K palette: pages and trace ID search.
import { Spotlight, type SpotlightActionData } from '@mantine/spotlight';
import { IconActivity, IconSearch } from '@tabler/icons-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export function CommandPalette() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const actions: SpotlightActionData[] = [
    {
      id: 'catalog',
      label: 'Software Catalog',
      description: 'All services with traffic, errors and latency',
      leftSection: <IconActivity size={16} />,
      onClick: () => void navigate('/apm/catalog'),
    },
  ];
  if (query.trim() !== '') {
    actions.unshift({
      id: 'search',
      label: `Open trace "${query.trim()}"`,
      description: 'By trace ID',
      leftSection: <IconSearch size={16} />,
      onClick: () => void navigate(`/search?q=${encodeURIComponent(query.trim())}`),
    });
  }

  return (
    <Spotlight
      actions={actions}
      query={query}
      onQueryChange={setQuery}
      shortcut={['mod + K', '/']}
      nothingFound="No matches"
      highlightQuery
      searchProps={{ leftSection: <IconSearch size={18} />, placeholder: 'Search by trace ID or page' }}
    />
  );
}
