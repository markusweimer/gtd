# GTD - Getting Things Done App

A cross-platform Getting Things Done (GTD) app built with React Native, TypeScript, and Expo. All data is stored in plaintext markdown files for maximum portability and sync capability.

## Features

- ✅ **Plaintext Storage**: All data stored in markdown files
- ✅ **Cross-Platform**: Runs on iOS, macOS, and Linux (planned)
- ✅ **GTD Methodology**: Follows David Allen's Getting Things Done system
- ✅ **File-based Routing**: Modern navigation with Expo Router
- ✅ **TypeScript**: Fully typed for better development experience
- ✅ **ESLint + Prettier**: Code quality and formatting

## Tech Stack

- **React Native 0.81** - Latest React Native version
- **React 19.1** - Latest React version
- **TypeScript 5.9** - Static typing
- **Expo 54** - Development and build tooling
- **Expo Router 6** - File-based navigation (like Next.js)
- **Expo File System** - Local file storage for markdown files

## Project Structure

```
gtd/
├── app/                      # Expo Router file-based routing
│   ├── _layout.tsx          # Root layout
│   └── (tabs)/              # Tab navigation
│       ├── _layout.tsx      # Tabs layout
│       ├── index.tsx        # Inbox screen
│       ├── next-actions.tsx # Next Actions screen
│       ├── projects.tsx     # Projects screen
│       └── more.tsx         # More lists screen
├── src/
│   ├── components/          # Reusable UI components
│   ├── types/               # TypeScript type definitions
│   │   └── gtd.ts          # GTD domain types
│   ├── services/            # Business logic services
│   │   └── fileStorage.ts  # File system operations
│   ├── hooks/               # Custom React hooks
│   ├── utils/               # Utility functions
│   └── constants/           # App constants
│       └── storage.ts      # Storage configuration
├── assets/                  # Images, fonts, etc.
├── .eslintrc.js            # ESLint configuration
├── .prettierrc.js          # Prettier configuration
├── tsconfig.json           # TypeScript configuration
└── package.json            # Dependencies and scripts
```

## GTD Data Structure

All GTD data is stored in the app's document directory:

```
gtd/
├── README.md               # System overview
├── inbox/                  # Uncategorized items
├── next-actions/           # Concrete actions by context
├── projects/               # Multi-step outcomes
├── waiting-for/            # Delegated items
├── someday-maybe/          # Future possibilities
├── reference/              # Supporting information
└── reviews/                # Weekly review notes
```

Each item is stored as a markdown file with frontmatter metadata:

```markdown
---
id: "1234567890-abc123"
type: "next_action"
createdAt: "2025-12-17T12:00:00.000Z"
context: "computer"
---

Write README for GTD app
```

## Getting Started

### Prerequisites

- Node.js 18+ installed
- npm or yarn
- iOS Simulator (for macOS) or Android Emulator
- Expo Go app (for testing on physical devices)

### Installation

```bash
# Install dependencies
npm install

# Start the development server
npm start
```

### Running on Different Platforms

```bash
# iOS (macOS only)
npm run ios

# Android
npm run android

# Web (for testing)
npm run web
```

## Development Scripts

```bash
# Type checking
npm run type-check

# Linting
npm run lint
npm run lint:fix

# Formatting
npm run format
npm run format:check
```

## GTD Workflow

This app implements the five steps of GTD:

1. **Capture** - Add items to your inbox
2. **Clarify** - Process inbox items (coming soon)
3. **Organize** - Move items to appropriate lists (coming soon)
4. **Reflect** - Weekly review (coming soon)
5. **Engage** - Do your next actions (coming soon)

## Current Features

### ✅ Implemented

- Inbox capture and viewing
- File system initialization
- Basic navigation structure
- TypeScript type system for GTD domain

### 🚧 Coming Soon

- Next Actions management with contexts
- Project planning and tracking
- Waiting For tracking
- Someday/Maybe list
- Weekly Review
- Quick capture widget
- Search and filtering
- File sync configuration

## Learning Resources

### TypeScript

- [TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/intro.html)
- [React TypeScript Cheatsheet](https://react-typescript-cheatsheet.netlify.app/)

### React Native

- [React Native Docs](https://reactnative.dev/docs/getting-started)
- [Expo Docs](https://docs.expo.dev/)
- [Expo Router Docs](https://docs.expo.dev/router/introduction/)

### GTD Methodology

- [Getting Things Done Book](https://gettingthingsdone.com/)
- [GTD Summary](https://hamberg.no/gtd/)

## File Sync

The markdown files can be synced across devices using:

- **iCloud Drive** - Built-in on Apple devices
- **Syncthing** - Open source, cross-platform
- **Git** - For version control
- **Dropbox/Google Drive** - Cloud storage

## Contributing

This is a personal learning project, but contributions and suggestions are welcome!

## License

MIT License - feel free to use this code for your own projects.

## Acknowledgments

- David Allen for the GTD methodology
- Expo team for excellent React Native tooling
- React Native community
