export interface ITypeImport {
  filePath: string;
  name: string;
  alias: string;
}

export interface ISymbol {
  filePath: string;
  packageName: string;
  name: string;
  kind: 'message' | 'enum';
}

export type TSymbolIndex = Map<string, ISymbol>;

export interface IRenderedFile {
  path: string;
  content: string;
}

export interface IGeneratedFilesProps {
  filename: string;
  packageName: string;
}

export interface IPackageExportsProps {
  main?: string;
  types?: string;
  exports?: Record<string, string>;
  scripts?: Record<string, string>;
  devDependencies?: Record<string, string>;
  typesVersions?: {
    '*': Record<string, string[]>;
  };
}
