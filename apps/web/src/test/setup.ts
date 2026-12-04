import '@testing-library/jest-dom/vitest';
import { transferableAbortController } from 'node:util';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// React Router constructs a Node Request, which requires a Node AbortSignal.
globalThis.AbortController = transferableAbortController().constructor as typeof AbortController;

afterEach(cleanup);
