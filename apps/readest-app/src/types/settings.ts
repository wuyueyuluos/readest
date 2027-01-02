import type { InkTool } from '@/services/handwriting/model';
import type { BookshelfState } from './bookshelf';
import { CustomTheme } from '@/styles/themes';
import { CustomFont } from '@/styles/fonts';
import { CustomTexture } from '@/styles/textures';
import { HighlightColor, HighlightStyle, UserHighlightColor, ViewSettings } from './book';
import { OPDSCatalog } from './opds';
import { WebSource } from './webSource';
import { ABSServer } from './audiobookshelf';
import type { CustomTranslator, TranslationPrompt } from './translation';
import type { CustomTTSService } from './customTTS';
import type { AISettings } from '@/services/ai/types';
import type { CoverSearchEngine } from '@/services/metadata/coverSearch';
import type { NotebookTab } from '@/store/notebookStore';
import type { DictionarySettings, ImportedDictionary } from '@/services/dictionaries/types';
import type { AnkiProfileSettings } from '@/services/vocabulary/types';

export type ThemeType = 'light' | 'dark' | 'auto';
export type LibraryViewModeType = 'grid' | 'list';
/** Masonry lays grid tiles out at each cover's own height (#8264). */
export type LibraryLayoutType = LibraryViewModeType | 'masonry';
export const LibrarySortByType = {
  Custom: 'custom',
  Title: 'title',
  Author: 'author',
  Updated: 'updated',
  Created: 'created',
  Series: 'series',
  Size: 'size',
  Format: 'format',
  Published: 'published',
  Progress: 'progress',
  Pages: 'pages',
  TimeRemaining: 'timeRemaining',
} as const;

export type LibrarySortByType = (typeof LibrarySortByType)[keyof typeof LibrarySortByType];

/**
 * Secondary sort key. Same options as the primary sort key plus `'none'` which
 * disables the secondary sort. When set to `'none'` and a smart default applies
 * (e.g. groupBy=Author -> series), the resolver in `libraryUtils` substitutes
 * the implicit default at sort time without persisting it. See
 * `resolveEffectiveSecondarySort`.
 */
export type LibrarySecondarySortByType = LibrarySortByType | 'none';

export type LibraryMetadataSortByType = Exclude<
  LibrarySortByType,
  typeof LibrarySortByType.Custom | typeof LibrarySortByType.Size
>;

export interface LibrarySortCriterion {
  by: LibraryMetadataSortByType;
  ascending: boolean;
}

export type LibraryCoverFitType = 'crop' | 'fit';

export const LibraryGroupByType = {
  None: 'none',
  Group: 'group',
  Series: 'series',
  Author: 'author',
  Tag: 'tag',
  Subject: 'subject',
  Status: 'status',
} as const;

/** Groups by a Calibre custom column, named by its lookup name without the `#` (#8706). */
export type CalibreGroupByType = `calibre:${string}`;

export type LibraryGroupByType =
  | (typeof LibraryGroupByType)[keyof typeof LibraryGroupByType]
  | CalibreGroupByType;

/** How far along the room it has a bar lies: from 0 at the left or top to 1. */
export interface BarPlace {
  x: number;
  y: number;
}

/** The drawing tools stand `upright` on a wide book and lie `flat` on a phone. */
export type DrawingToolsPlaces = Partial<Record<'upright' | 'flat', BarPlace>>;

export interface ReadSettings {
  sideBarWidth: string;
  isSideBarPinned: boolean;
  notebookWidth: string;
  isNotebookPinned: boolean;
  notebookActiveTab: NotebookTab;
  translationProvider: string;
  translateTargetLang: string;
  /**
   * Global Word Lens toggle: auto-download a gloss pack on demand when the
   * pair isn't cached locally. When off, the reader never fetches packs
   * silently; users download them explicitly from the Word Lens sub-page.
   */
  wordLensAutoDownload: boolean;
  highlightStyle: HighlightStyle;
  highlightStyles: Record<HighlightStyle, HighlightColor>;

  customHighlightColors: Record<HighlightColor, string>;
  userHighlightColors: UserHighlightColor[];
  defaultHighlightLabels: Partial<Record<HighlightColor, string>>;
  customTtsHighlightColors: string[];
  customThemes: CustomTheme[];

  /** Ink color and pen width for the handwriting tool, remembered per install. */
  handwritingColor: string;
  handwritingWidth: number;
  /** The drawing tool last used, and the marker's own color and width. */
  handwritingTool: InkTool;
  handwritingMarkerColor: string;
  handwritingMarkerWidth: number;
  /** Where the drawing tools were dragged to on this device. */
  handwritingToolsPlaces?: DrawingToolsPlaces;
}

export interface KeyBinding {
  /**
   * `native` = media keys forwarded by the OS bridge; `dom` = keyboard/D-pad keys;
   * `gamepad` = a Web Gamepad API button or stick direction.
   */
  source: 'native' | 'dom' | 'gamepad';
  /** Native key name (e.g. `MediaNext`), DOM `event.code` (e.g. `ArrowLeft`) or gamepad input (`Button12`, `Axis1-`). */
  id: string;
  /** Human-readable label shown in settings. */
  label: string;
  /** DOM modifier state. Optional so persisted single-key bindings remain valid. */
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  metaKey?: boolean;
  altGraphKey?: boolean;
}

export interface HardwarePageTurnerSettings {
  enabled: boolean;
  bindings: {
    pagePrev: KeyBinding | null;
    pageNext: KeyBinding | null;
    sectionPrev: KeyBinding | null;
    sectionNext: KeyBinding | null;
    /** E-ink full screen refresh (clears ghosting). Optional: absent on settings persisted before the feature existed. */
    refresh?: KeyBinding | null;
  };
}

export interface SystemSettings {
  version: number;
  migrationVersion: number;
  localBooksDir: string;
  customRootDir?: string;
  /**
   * Absolute paths the user has registered as "external library folders" —
   * directories managed by the user (or another reader app, e.g. Duokan,
   * Calibre, Moon+ Reader) that Readest should read in place instead of
   * copying into Books/<hash>/. Each entry must be an absolute path; entries
   * are matched as path-prefix roots when ingesting a file. Device-local
   * (path is meaningful only on this filesystem) and excluded from cloud
   * settings backups via `BACKUP_SETTINGS_BLACKLIST`.
   */
  externalLibraryFolders?: string[];
  /**
   * Absolute paths of the external library folders the user has opted into
   * auto-import for. On library open and whenever the app regains focus,
   * Readest re-scans each of these and imports any newly-added book files.
   * A subset of {@link externalLibraryFolders} (auto-import requires the
   * folder to be read in place). Set per-folder from the Import-from-Folder
   * dialog. Desktop + Android only. Device-local (paths are meaningful only
   * on this filesystem) and excluded from cloud settings backups via
   * `BACKUP_SETTINGS_BLACKLIST`.
   */
  autoImportFolders?: string[];
  /**
   * The subset of {@link autoImportFolders} the user imported with "Import all
   * into library" (flatten). Auto-imported books from those folders go straight
   * to the library root; every other watched folder mirrors its subfolders as
   * groups, matching the dialog's default "Create groups from subfolders" —
   * which is also what a folder watched before this list existed falls back to.
   * Device-local, and excluded from cloud settings backups alongside
   * {@link autoImportFolders}.
   */
  autoImportFlattenFolders?: string[];
  /**
   * The file formats (lower-case extensions) ticked when each of
   * {@link autoImportFolders} was imported, keyed by the folder's path as
   * stored there. Auto-import picks up only these formats; a folder watched
   * before this map existed has no entry and picks up every supported book
   * format. Device-local, and excluded from cloud settings backups alongside
   * {@link autoImportFolders}.
   */
  autoImportFolderFormats?: Record<string, string[]>;
  /**
   * The "File size larger than" threshold (KB) chosen when each of
   * {@link autoImportFolders} was imported, keyed by the folder's path as
   * stored there. Auto-import skips smaller files; a folder watched before this
   * map existed has no entry and falls back to the dialog's default threshold.
   * Device-local, and excluded from cloud settings backups alongside
   * {@link autoImportFolders}.
   */
  autoImportFolderMinSizes?: Record<string, number>;
  /**
   * The groups renamed in the library since each of {@link autoImportFolders}
   * was watched, keyed by the folder's path as stored there, then by the group
   * name its subfolder stands for. Auto-import puts new books in the renamed
   * group instead of bringing the old name back. Device-local, and excluded
   * from cloud settings backups alongside {@link autoImportFolders}.
   */
  autoImportFolderGroups?: Record<string, Record<string, string>>;
  /**
   * How many of the next unread books to keep on this device, keyed by the
   * series' name. Device-local, and excluded from cloud settings backups via
   * `BACKUP_SETTINGS_BLACKLIST`.
   */
  keepOffline?: Record<string, number>;

  keepLogin: boolean;
  alwaysOnTop: boolean;
  openBookInNewWindow: boolean;
  ttsNarrationSkipSeconds?: number;
  autoCheckUpdates: boolean;
  updateChannel: 'stable' | 'nightly';
  screenWakeLock: boolean;
  /** Keep the screen awake only while Read Aloud plays. */
  ttsScreenWakeLock: boolean;
  /** Mobile: open links in books, notes and dictionaries over the reader (#9518). */
  openLinksInApp: boolean;
  /** Show the open book's cover on a foldable's outer screen while unfolded (Android). */
  coverScreenEnabled: boolean;
  /** How much to dim that cover, in percent. */
  coverScreenDim: number;
  /** Show the whole cover, or crop it to fill the outer screen. */
  coverScreenFit: LibraryCoverFitType;
  autohideCursor: boolean;
  screenBrightness: number;
  autoScreenBrightness: boolean;
  swipeBrightnessGesture: boolean;
  hardwarePageTurner: HardwarePageTurnerSettings;
  /**
   * Replay a connected controller's buttons and sticks as key events in the
   * reader. Off is a real need on handhelds whose own remapper (Steam Input on
   * the Steam Deck) already binds those buttons to keys, so every press would
   * otherwise land twice (issue #5979).
   */
  gamepadEnabled: boolean;
  /** Mouse wheel down turns to the previous page in paginated mode (#6439). */
  reverseWheelPaging: boolean;
  /** Hide the e-ink library's Previous/Next buttons; keys still page. */
  hideBookshelfPageButtons: boolean;
  alwaysShowStatusBar: boolean;
  openLastBooks: boolean;
  lastOpenBooks: string[];
  autoImportBooksOnOpen: boolean;
  savedBookCoverForLockScreen: string;
  savedBookCoverForLockScreenPath: string;
  telemetryEnabled: boolean;
  discordRichPresenceEnabled: boolean;
  bookshelves?: BookshelfState;
  libraryViewMode: LibraryLayoutType;
  librarySortBy: LibrarySortByType;
  /**
   * Custom order picked in the View menu. Kept out of `librarySortBy`, which
   * stays a metadata sort: releases before custom order give every shelf with
   * an unknown sort no books, so a downgrade would open on an empty library.
   */
  librarySortCustom?: boolean;
  librarySortAscending: boolean;
  /**
   * Whether the primary sort uses a smart default derived from `libraryGroupBy`.
   * When `true` and grouping by Series, the effective primary sort becomes
   * Series at sort time (the stored `librarySortBy` is left unchanged so users
   * who later turn auto off keep their previous explicit pick). Flipped to
   * `false` the moment the user picks any primary sort in the menu.
   */
  librarySortByAuto: boolean;
  libraryThenSortBy: LibrarySecondarySortByType;
  /** Sort order of the secondary ("Then by") key, independent of `librarySortAscending` (#5119). */
  libraryThenSortAscending: boolean;
  /** Ordered list of unique metadata sort criteria (highest priority first) with per-criterion direction. */
  librarySortOrder?: LibrarySortCriterion[];
  libraryGroupBy: LibraryGroupByType;
  /** Whether the View menu's Group by... and Sort by... sections open expanded (#7893). */
  libraryGroupByExpanded: boolean;
  librarySortByExpanded: boolean;
  libraryCoverFit: LibraryCoverFitType;
  libraryAutoColumns: boolean;
  libraryColumns: number;
  librarySkeuomorphicCovers: boolean;
  /**
   * When true, the library hides real cover images and shows a plain
   * title/author panel instead. Privacy escape hatch for when the shelf is
   * visible to others.
   */
  libraryHideCovers: boolean;
  /** Show the recently-read carousel at the top of the library (issue #3797). */
  libraryRecentShelfEnabled: boolean;
  /**
   * Book Details sits pinned beside the library shelf: a tap shows a book
   * there and a double tap opens it (#7908). Ignored on a window under 840px.
   */
  libraryBookDetailsPinned: boolean;
  /** Width of the pinned Book Details beside the shelf, in px. */
  libraryBookDetailsWidth: number;
  /**
   * Library page background texture, configured independently from the reader
   * background (issue #4743). When any of these is undefined the library
   * inherits the corresponding `globalViewSettings.background*` value, so an
   * existing user's bookshelf looks unchanged until they pick a library
   * texture. Device-local (the texture *selection* never syncs, matching the
   * reader's `backgroundTextureId`); only the imported image binaries sync via
   * the `texture` replica kind. Resolved by `getLibraryViewSettings`.
   */
  libraryBackgroundTextureId?: string;
  libraryBackgroundOpacity?: number;
  libraryBackgroundSize?: string;
  customFonts: CustomFont[];
  /**
   * Absolute paths of folders whose fonts are used where they are, without
   * copying them into Readest. Device-local, and excluded from cloud settings
   * backups via `BACKUP_SETTINGS_BLACKLIST`.
   */
  fontFolders?: string[];
  customTextures: CustomTexture[];
  customDictionaries: ImportedDictionary[];
  dictionarySettings: DictionarySettings;
  /** The card profiles Sync with Anki uses (#7849); Readest's own cards without one. */
  ankiProfiles?: AnkiProfileSettings;
  opdsCatalogs: OPDSCatalog[];
  /** How OPDS feeds lay out their entries: covers, or rows with whole titles (#8127). */
  opdsViewMode: LibraryViewModeType;
  absServers: ABSServer[];
  /** User-configured translation backends. */
  customTranslators?: CustomTranslator[];
  /** User translation prompts. */
  translationPrompts?: TranslationPrompt[];
  /** User OpenAI-compatible speech services. */
  customTTSServices?: CustomTTSService[];
  /** Saved sites for the "From Web Browser" import (#5775). Device-local. */
  webSources?: WebSource[];
  /** Additional image-search engines for the cover editor. Device-local. */
  coverSearchEngines?: CoverSearchEngine[];
  metadataSeriesCollapsed: boolean;
  metadataOthersCollapsed: boolean;
  metadataDescriptionCollapsed: boolean;
  metadataStatsCollapsed: boolean;
  /**
   * App-lock PIN. When `pinCodeEnabled` is true, the user must enter
   * a 4-digit PIN before the library/reader is rendered on app launch.
   * `pinCodeHash` is `bytesToHex(PBKDF2-SHA256(pin, hexToBytes(pinCodeSalt)))`,
   * never the plaintext PIN. Cleared together with `pinCodeEnabled = false`
   * when the user disables the lock.
   */
  pinCodeEnabled?: boolean;
  pinCodeHash?: string;
  pinCodeSalt?: string;
  /**
   * Mobile-only. When true AND a PIN lock is configured AND the device
   * has enrolled biometrics, the app-lock screen prompts for biometrics
   * (fingerprint / Face ID) first and falls back to the PIN. No effect on
   * desktop/web (no biometric plugin). `undefined` is treated as `false`
   * so existing PIN users are never silently switched to biometric.
   */
  biometricUnlockEnabled?: boolean;

  aiSettings: AISettings;
  // Global read settings that apply to the reader page
  globalReadSettings: ReadSettings;
  // Global view settings that apply to all books, and can be overridden by book-specific view settings
  globalViewSettings: ViewSettings;
}
