import createQr from 'qrcode-generator';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

const QUIET_ZONE_CELLS = 4;

// The library stores one byte per character, and team names can be in any language, so hand it
// the UTF-8 bytes. A lone surrogate from a cut-off emoji would make encodeURIComponent throw.
function toUtf8Bytes(value: string): string {
  return encodeURIComponent(value.replace(/[\uD800-\uDFFF]/gu, '?')).replace(
    /%([0-9A-F]{2})/g,
    (_, hex) => String.fromCharCode(parseInt(hex, 16)),
  );
}

function encode(value: string): boolean[][] {
  const code = createQr(0, 'M');
  code.addData(toUtf8Bytes(value), 'Byte');
  code.make();
  const size = code.getModuleCount();
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (__, col) => code.isDark(row, col)),
  );
}

/** Generated entirely on the device, so it works with no connection. */
export function QrCode({
  value,
  size,
  accessibilityLabel,
}: {
  value: string;
  size: number;
  accessibilityLabel: string;
}) {
  const rows = useMemo(() => encode(value), [value]);
  // Whole pixels keep the squares crisp, which is what cameras need to read it.
  const cell = Math.max(1, Math.floor(size / (rows.length + QUIET_ZONE_CELLS * 2)));

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[styles.code, { padding: cell * QUIET_ZONE_CELLS }]}
    >
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((dark, c) => (
            <View
              key={c}
              style={{
                width: cell,
                height: cell,
                backgroundColor: dark ? colors.black : colors.white,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  code: { alignSelf: 'center', backgroundColor: colors.white },
  row: { flexDirection: 'row' },
});
