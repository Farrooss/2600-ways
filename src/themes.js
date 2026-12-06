// Colour themes. Every colour a game draws comes from the active palette. GPL-3.0-or-later.

export const THEMES = [
  {
    name: 'Tokyo Night', mode: 'dark',
    bg: '#1a1b26', bg2: '#24283b', line: '#3b4261', fg: '#c0caf5', dim: '#565f89',
    red: '#f7768e', orange: '#ff9e64', yellow: '#e0af68', green: '#9ece6a',
    cyan: '#7dcfff', blue: '#7aa2f7', purple: '#bb9af7', pink: '#ff79c6',
  },
  {
    name: 'Catppuccin', mode: 'dark',
    bg: '#1e1e2e', bg2: '#313244', line: '#45475a', fg: '#cdd6f4', dim: '#6c7086',
    red: '#f38ba8', orange: '#fab387', yellow: '#f9e2af', green: '#a6e3a1',
    cyan: '#89dceb', blue: '#89b4fa', purple: '#cba6f7', pink: '#f5c2e7',
  },
  {
    name: 'Gruvbox', mode: 'dark',
    bg: '#282828', bg2: '#3c3836', line: '#504945', fg: '#ebdbb2', dim: '#928374',
    red: '#fb4934', orange: '#fe8019', yellow: '#fabd2f', green: '#b8bb26',
    cyan: '#8ec07c', blue: '#83a598', purple: '#d3869b', pink: '#d3869b',
  },
  {
    name: 'Nord', mode: 'dark',
    bg: '#2e3440', bg2: '#3b4252', line: '#4c566a', fg: '#eceff4', dim: '#7b88a1',
    red: '#bf616a', orange: '#d08770', yellow: '#ebcb8b', green: '#a3be8c',
    cyan: '#88c0d0', blue: '#81a1c1', purple: '#b48ead', pink: '#b48ead',
  },
  {
    name: 'Rose Pine', mode: 'dark',
    bg: '#191724', bg2: '#26233a', line: '#403d52', fg: '#e0def4', dim: '#6e6a86',
    red: '#eb6f92', orange: '#f6c177', yellow: '#f6c177', green: '#9ccfd8',
    cyan: '#9ccfd8', blue: '#3e8fb0', purple: '#c4a7e7', pink: '#ebbcba',
  },
  {
    name: 'Everforest', mode: 'dark',
    bg: '#2d353b', bg2: '#343f44', line: '#475258', fg: '#d3c6aa', dim: '#859289',
    red: '#e67e80', orange: '#e69875', yellow: '#dbbc7f', green: '#a7c080',
    cyan: '#83c092', blue: '#7fbbb3', purple: '#d699b6', pink: '#d699b6',
  },
  {
    name: 'Kanagawa', mode: 'dark',
    bg: '#1f1f28', bg2: '#2a2a37', line: '#363646', fg: '#dcd7ba', dim: '#727169',
    red: '#e82424', orange: '#ffa066', yellow: '#e6c384', green: '#98bb6c',
    cyan: '#7fb4ca', blue: '#7e9cd8', purple: '#957fb8', pink: '#d27e99',
  },
  {
    name: 'Matrix', mode: 'dark',
    bg: '#050a05', bg2: '#0c160c', line: '#1d3a1d', fg: '#b6f5b6', dim: '#3f7a3f',
    red: '#ff5f5f', orange: '#ffaf5f', yellow: '#d7ff5f', green: '#5fff5f',
    cyan: '#5fffd7', blue: '#5fafff', purple: '#af87ff', pink: '#ff87d7',
  },
  {
    name: 'Latte (light)', mode: 'light',
    bg: '#eff1f5', bg2: '#e6e9ef', line: '#ccd0da', fg: '#4c4f69', dim: '#8c8fa1',
    red: '#d20f39', orange: '#fe640b', yellow: '#df8e1d', green: '#40a02b',
    cyan: '#04a5e5', blue: '#1e66f5', purple: '#8839ef', pink: '#ea76cb',
  },
];

// Player colours, in join order, as palette keys.
export const PLAYER_KEYS = ['blue', 'red', 'green', 'yellow'];
