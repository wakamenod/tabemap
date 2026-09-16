import { StyleSheet, Text, View } from 'react-native';

type Props = {
  message: string;
};

/** 画面上部に重ねて出す注意書き。権限拒否や取得失敗の通知に使う。 */
export function NoticeBanner({ message }: Props) {
  return (
    <View style={styles.banner}>
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: 'rgba(17, 24, 39, 0.85)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  text: {
    color: '#ffffff',
    fontSize: 13,
    lineHeight: 18,
  },
});
