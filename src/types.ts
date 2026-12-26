export type CategoryId =
  | 'pdf'
  | 'to-pdf'
  | 'office'
  | 'images'
  | 'video'
  | 'audio'
  | 'smart'
  | 'daily';

export type ThemeMode = 'light' | 'dark';
export type FontScale = 1 | 2 | 3;

export interface ToolCategory {
  id: CategoryId;
  label: string;
  shortLabel: string;
  description: string;
  iconName: string;
}

export interface ToolEntry {
  id: string;
  category: CategoryId;
  title: string;
  summary: string;
  keywords: string[];
  loader: () => Promise<{ default: React.ComponentType<ToolComponentProps> }>;
}

export interface ToolComponentProps {
  onOpenTool: (toolId: string) => void;
}
