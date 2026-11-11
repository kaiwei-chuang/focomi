export const providers = [
  { id: 'spotify', name: 'Spotify', url: 'https://open.spotify.com/', mark: '≋', color: '#1db954' },
  { id: 'youtube', name: 'YouTube Music', url: 'https://music.youtube.com/', mark: '▶', color: '#e34040' },
  { id: 'apple', name: 'Apple Music', url: 'https://music.apple.com/', mark: '♫', color: '#de4467' },
] as const;
export type MusicProvider = typeof providers[number]['id'];
