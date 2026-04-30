import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../contexts/ThemeContext';

interface Props {
  title: string;
  initials?: string;
  onAvatarPress?: () => void;
  showNotifDot?: boolean;
}

export default function HeaderBar({ title, initials = '?', onAvatarPress, showNotifDot = false }: Props) {
  const { theme: T } = useTheme();
  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color: T.text }]}>{title}</Text>
      <View style={styles.right}>
        <View style={[styles.iconBtn, { backgroundColor: T.iconBtnBg, borderColor: T.iconBtnBorder }]}>
          <Text style={styles.bellIcon}>🔔</Text>
          {showNotifDot && <View style={[styles.notifDot, { borderColor: T.cardSolid }]} />}
        </View>
        <TouchableOpacity onPress={onAvatarPress} activeOpacity={0.8} style={[styles.avatar, { backgroundColor: T.gold }]}>
          <Text style={styles.avatarText}>{initials}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bellIcon: { fontSize: 18 },
  notifDot: { position: 'absolute', top: 7, right: 7, width: 8, height: 8, borderRadius: 4, backgroundColor: '#EF4444', borderWidth: 1.5 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#000', fontSize: 14, fontWeight: '800' },
});
