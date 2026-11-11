export type FriendStatus = 'Studying' | 'On Break' | 'Offline';
export interface Friend { id: string; name: string; initials: string; status: FriendStatus; subject: string; color: string }
// Replace this source with a real-time adapter when accounts are introduced.
export const mockFriends: Friend[] = [
  { id: '1', name: 'Alex Chen', initials: 'AC', status: 'Studying', subject: 'Learning something new', color: 'sage' },
  { id: '2', name: 'Sophie Park', initials: 'SP', status: 'On Break', subject: 'Taking a little breather', color: 'peach' },
  { id: '3', name: 'Jamie Wilson', initials: 'JW', status: 'Offline', subject: 'Back another time', color: 'lavender' },
];
