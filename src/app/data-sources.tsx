import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  LICENSES,
  OVERTURE_RELEASE,
  PLACE_ATTRIBUTIONS,
  PLACE_CHANGES,
} from '@/features/data-sources/data-sources';
import { FOURSQUARE_NOTICE } from '@/features/data-sources/licenses/foursquare-notice';

/** お店の候補に使っているデータの出典とライセンス。表示はライセンスの条件なので、消さないこと。 */
export default function DataSourcesScreen() {
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
    >
      <Section title="お店の候補">
        <Text style={styles.body}>
          お店を登録するときに出る候補は、Overture Maps Foundation（overturemaps.org）の places
          データ（{OVERTURE_RELEASE}）を加工したものです。
        </Text>
        {PLACE_ATTRIBUTIONS.map((attribution) => (
          <Bullet key={attribution}>{attribution}</Bullet>
        ))}
      </Section>

      <Section title="元のデータから変えた点">
        <Text style={styles.body}>Foursquare のものを含め、次のように変更しています。</Text>
        {PLACE_CHANGES.map((change) => (
          <Bullet key={change}>{change}</Bullet>
        ))}
        <Text style={styles.body}>住所を直すために、日本郵便の郵便番号データを使っています。</Text>
      </Section>

      <Section title="Foursquare の NOTICE">
        <Text style={styles.legal}>{FOURSQUARE_NOTICE.trim()}</Text>
      </Section>

      <Section title="ライセンスの本文">
        {LICENSES.map(({ name, text }) => (
          <License key={name} name={name} text={text} />
        ))}
      </Section>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Bullet({ children }: { children: string }) {
  return (
    <View style={styles.bullet}>
      <Text style={styles.body} accessible={false}>
        ・
      </Text>
      <Text style={[styles.body, styles.bulletText]}>{children}</Text>
    </View>
  );
}

/** 押すと本文が開く。長いので、最初は閉じておく */
function License({ name, text }: { name: string; text: string }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name} の本文`}
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen((current) => !current)}
        style={({ pressed }) => [styles.licenseButton, pressed && styles.pressed]}
      >
        <Text style={styles.licenseName}>{name}</Text>
        <Text style={styles.toggle}>{isOpen ? '閉じる' : '本文を読む'}</Text>
      </Pressable>
      {isOpen && <Text style={styles.legal}>{text.replace(/^\n+|\n+$/g, '')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  content: {
    padding: 16,
    gap: 28,
  },
  section: {
    gap: 8,
  },
  heading: {
    fontSize: 17,
    fontWeight: '600',
    color: '#111827',
  },
  body: {
    fontSize: 14,
    lineHeight: 21,
    color: '#374151',
  },
  bullet: {
    flexDirection: 'row',
  },
  bulletText: {
    flex: 1,
  },
  legal: {
    fontSize: 12,
    lineHeight: 18,
    color: '#374151',
  },
  licenseButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  licenseName: {
    fontSize: 15,
    color: '#111827',
  },
  toggle: {
    fontSize: 14,
    color: '#2563eb',
  },
  pressed: {
    opacity: 0.5,
  },
});
