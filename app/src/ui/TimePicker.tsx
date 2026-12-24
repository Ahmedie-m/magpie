// Time selector: presets plus free text like "30m" or "3d".
import { Button, Divider, Menu, TextInput } from '@mantine/core';
import { IconClock } from '@tabler/icons-react';
import { useState } from 'react';

export function TimePicker({
  value,
  label,
  presets,
  describe,
  isValid,
  onChange,
}: {
  value: string;
  label: string;
  presets: readonly string[];
  describe: (range: string) => string;
  isValid: (text: string) => number | undefined;
  onChange: (range: string) => void;
}) {
  const [text, setText] = useState('');
  return (
    <Menu position="bottom-end" width={220} shadow="md">
      <Menu.Target>
        <Button variant="default" leftSection={<IconClock size={14} />}>
          <span className="mono">{value}</span>&nbsp;&nbsp;{label}
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <TextInput
          placeholder="e.g. 30m, 6h, 3d"
          value={text}
          error={text !== '' && isValid(text) === undefined ? 'Use N + m, h, d or w' : undefined}
          onChange={(e) => {
            setText(e.currentTarget.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && isValid(text) !== undefined) onChange(text.trim().toLowerCase());
          }}
          mb={4}
        />
        <Divider my={4} />
        {presets.map((p) => (
          <Menu.Item
            key={p}
            onClick={() => {
              onChange(p);
            }}
            leftSection={<span className="mono">{p}</span>}
          >
            {describe(p)}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}
