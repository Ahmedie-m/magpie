// Theme menu and Ctrl+Alt+D cycling.
import { Menu, UnstyledButton, useMantineColorScheme, type MantineColorScheme } from '@mantine/core';
import { useHotkeys } from '@mantine/hooks';
import { IconDeviceDesktop, IconMoon, IconSun } from '@tabler/icons-react';

const ORDER: MantineColorScheme[] = ['dark', 'light', 'auto'];
const LABEL: Record<MantineColorScheme, string> = { dark: 'Dark', light: 'Light', auto: 'System' };
const ICON = { dark: IconMoon, light: IconSun, auto: IconDeviceDesktop } as const;

export function ThemeSwitch({ className }: { className: string }) {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  useHotkeys([
    [
      'ctrl+alt+D',
      () => {
        const next = ORDER[(ORDER.indexOf(colorScheme) + 1) % ORDER.length] ?? 'dark';
        setColorScheme(next);
      },
    ],
  ]);
  const Current = ICON[colorScheme];
  return (
    <Menu position="right-end" withArrow>
      <Menu.Target>
        <UnstyledButton className={className}>
          <Current size={18} stroke={1.6} className="nav-icon" />
          <span className="nav-label" style={{ flex: 1 }}>
            Theme: {LABEL[colorScheme]}
          </span>
        </UnstyledButton>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>Ctrl+Alt+D cycles</Menu.Label>
        {ORDER.map((scheme) => {
          const Icon = ICON[scheme];
          return (
            <Menu.Item
              key={scheme}
              leftSection={<Icon size={14} />}
              onClick={() => {
                setColorScheme(scheme);
              }}
            >
              {LABEL[scheme]}
            </Menu.Item>
          );
        })}
      </Menu.Dropdown>
    </Menu>
  );
}
