import type { IMonorepoOutputProps } from '../../../interface';
import { combine } from '../../../utils/stringUtils';

export function createMonorepoRootDirPath(
  config: IMonorepoOutputProps,
): string {
  const { packageName, workspacePath } = config;

  return combine(
    {
      joinWith: '/',
    },
    workspacePath,
    packageName,
  );
}
