import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import ImageCropDialog from './ImageCropDialog';

it('previews the full source image and exports the area selected by the user', async () => {
  const drawImage = vi.fn();
  const onComplete = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe() {
      this.callback([{ contentRect: { width: 300, height: 300 } }] as ResizeObserverEntry[], this);
    }
    unobserve() {}
    disconnect() {}
  });
  const dialogPrototype = HTMLDialogElement.prototype;
  const originalShowModal = Object.getOwnPropertyDescriptor(dialogPrototype, 'showModal');
  Object.defineProperty(dialogPrototype, 'showModal', { configurable: true, value: vi.fn() });
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = vi.fn(() => 'blob:crop-preview');
    static revokeObjectURL = vi.fn();
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
    callback(new Blob(['crop'], { type: 'image/jpeg' }));
  });

  const file = new File(['photo'], 'photo.png', { type: 'image/png' });
  const view = render(<ImageCropDialog file={file} aspect={1} title="ครอปรูปโปรไฟล์" onComplete={onComplete} onCancel={vi.fn()} />);
  try {
    const preview = screen.getByAltText('ตัวอย่างพื้นที่ภาพที่จะบันทึก');
    Object.defineProperties(preview, { naturalWidth: { value: 1200 }, naturalHeight: { value: 600 } });
    fireEvent.load(preview);
    expect(preview).toHaveStyle({ width: '600px', height: '300px' });
    fireEvent.keyDown(screen.getByLabelText('พื้นที่ครอปรูปภาพ'), { key: 'ArrowRight' });
    fireEvent.click(screen.getByText('ใช้รูปภาพ'));
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ name: 'photo-cropped.jpg' })));
    expect(drawImage).toHaveBeenCalledWith(preview, 288, 0, 600, 600, 0, 0, 1200, 1200);
  } finally {
    view.unmount();
    if (originalShowModal) Object.defineProperty(dialogPrototype, 'showModal', originalShowModal);
    else Reflect.deleteProperty(dialogPrototype, 'showModal');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
