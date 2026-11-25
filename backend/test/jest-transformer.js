const { TsJestTransformer } = require('ts-jest');

const MAPPED_TYPES_DIST = /[\\/]@nestjs[\\/]mapped-types[\\/]dist[\\/]/;

/**
 * @nestjs/mapped-types v12 ships ESM-only output. Once Jest transpiles it to
 * CommonJS, its locally declared `require` (built from `import.meta.url`)
 * collides with the `require` parameter of Jest's module wrapper. Remove that
 * declaration so Jest supplies `require`, then let ts-jest handle the rest of
 * the package normally.
 */
function sanitize(sourceText, sourcePath) {
  if (!MAPPED_TYPES_DIST.test(sourcePath)) {
    return sourceText;
  }

  return sourceText
    .replace(/const require = createRequire\(import\.meta\.url\);/g, '')
    .replace(/import\.meta\.url/g, '__filename');
}

class JestTransformer extends TsJestTransformer {
  process(sourceText, sourcePath, transformOptions) {
    return super.process(
      sanitize(sourceText, sourcePath),
      sourcePath,
      transformOptions,
    );
  }

  async processAsync(sourceText, sourcePath, transformOptions) {
    return super.processAsync(
      sanitize(sourceText, sourcePath),
      sourcePath,
      transformOptions,
    );
  }

  getCacheKey(sourceText, sourcePath, transformOptions) {
    return super.getCacheKey(
      sanitize(sourceText, sourcePath),
      sourcePath,
      transformOptions,
    );
  }

  async getCacheKeyAsync(sourceText, sourcePath, transformOptions) {
    return super.getCacheKeyAsync(
      sanitize(sourceText, sourcePath),
      sourcePath,
      transformOptions,
    );
  }
}

module.exports = new JestTransformer();
