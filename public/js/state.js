export const state = {
  user: null,
  children: [],
  demoAccounts: [],
  activeTab: 'home',
  profileUserId: null,
  trainingSubTab: 'schedule',
  commsSubTab: 'board',
  selectedChannelId: null,
  adminSubTab: 'retention',
  onNavigate: null,
  onAuthChange: null,
};

export function navigate(tab, opts = {}) {
  state.activeTab = tab;
  if (opts.profileUserId !== undefined) state.profileUserId = opts.profileUserId;
  if (opts.trainingSubTab) state.trainingSubTab = opts.trainingSubTab;
  if (opts.commsSubTab) state.commsSubTab = opts.commsSubTab;
  if (opts.selectedChannelId) state.selectedChannelId = opts.selectedChannelId;
  if (opts.adminSubTab) state.adminSubTab = opts.adminSubTab;
  if (state.onNavigate) state.onNavigate();
}
