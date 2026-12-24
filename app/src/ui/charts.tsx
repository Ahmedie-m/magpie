// Every chart in the app. Lines are linear, so they never invent values between data points,
// and nothing animates, so data reads as soon as it is drawn. The only module allowed to import @mantine/charts
// (ESLint), so these defaults cannot be skipped.
import {
  AreaChart,
  LineChart,
  Sparkline as MantineSparkline,
  type AreaChartProps,
  type LineChartProps,
} from '@mantine/charts';

/** Shared look of the timeseries charts; exported so the test can check it. */
export const TIMESERIES_DEFAULTS = { curveType: 'linear', withDots: false, gridAxis: 'y', tickLine: 'none' } as const;
/** Recharts' per-series option: a JSON boolean the library requires (an external API value). */
export const STILL = { isAnimationActive: false } as const;

type Fixed = keyof typeof TIMESERIES_DEFAULTS | 'areaProps' | 'lineProps';

export function TimeseriesArea(props: Omit<AreaChartProps, Fixed>) {
  return <AreaChart {...props} {...TIMESERIES_DEFAULTS} areaProps={STILL} />;
}

export function TimeseriesLine(props: Omit<LineChartProps, Fixed>) {
  return <LineChart {...props} {...TIMESERIES_DEFAULTS} lineProps={STILL} />;
}

export function Sparkline({ data, color = 'accent.5' }: { data: number[]; color?: string }) {
  if (data.length < 2) return null;
  return (
    <MantineSparkline
      w={110}
      h={24}
      data={data}
      curveType={TIMESERIES_DEFAULTS.curveType}
      color={color}
      fillOpacity={0.25}
      strokeWidth={1.3}
      areaProps={STILL}
    />
  );
}
