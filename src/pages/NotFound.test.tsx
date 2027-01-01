import { renderToStaticMarkup } from 'react-dom/server';
import { HelmetProvider, type HelmetServerState } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import NotFound from './NotFound';

describe('missing-page search instructions', () => {
  it('excludes missing pages from indexing while allowing their links to be followed', () => {
    const context = {} as { helmet: HelmetServerState };
    renderToStaticMarkup(
      <HelmetProvider context={context}>
        <MemoryRouter initialEntries={['/missing-page']}>
          <NotFound />
        </MemoryRouter>
      </HelmetProvider>,
    );
    expect(context.helmet.meta.toString()).toContain('name="robots" content="noindex, follow"');
  });
});