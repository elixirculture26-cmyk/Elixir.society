const paths = {
  feed: 'M3 10 12 3l9 7v10H15v-7H9v7H3Z',
  discover: 'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z',
  jobs: 'M3 7h18v13H3z M8 7V4h8v3 M3 11q9 5 18 0 M12 13v3',
  saved: 'M5 4Q5 3 6 3H18Q19 3 19 4V21L12 16L5 21Z',
  library: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  invest: 'M3 20h18M5 16v-3m6 3V9m6 7v-5M4 9l6-5 5 2 5-4m-4 0h4v4',
  people: 'M15 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2a6 5 0 0 1 6-5h4a6 5 0 0 1 6 5v2',
  orgs: 'M3 21h18M5 21V3h10v18m0-12h5v12M8 7h4M8 11h4m-4 4h4',
  groups: 'M15 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0M6 20a6 6 0 0 1 12 0M5 6a3 3 0 0 0 0 6M2 19q0-4 4-4M19 6a3 3 0 0 1 0 6M22 19q0-4-4-4',
  research: 'M8 3h8m-6 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15h10',
  courses: 'M2 9l10-5 10 5-10 5ZM6 11v6q6 5 12 0v-6m4-2v7',
  messages: 'M3 4h18v14H9l-6 4ZM7 9h10M7 13h6',
  ads: 'M3 9h6l11-5v16L9 15H3ZM9 9v6M5 15l2 6h4l-2-6',
  dashboard: 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
  all: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  refresh: 'M21 4v6h-6M3 20v-6h6M20.5 10A8.6 8.6 0 0 0 5 7M3.5 14A8.6 8.6 0 0 0 19 17',
};

export const icon = name =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
