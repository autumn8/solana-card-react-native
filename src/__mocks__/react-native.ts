/** Minimal mock for react-native in unit tests. */

export const Platform = {
  OS: 'android' as 'android' | 'ios',
  select: (obj: Record<string, unknown>) => obj[Platform.OS] ?? obj.default,
};
