import '@testing-library/jest-dom/vitest';
import '../i18n';
import { afterEach } from 'vitest';
import { clearQueryCache } from '../api/cacheStore';

afterEach(clearQueryCache);