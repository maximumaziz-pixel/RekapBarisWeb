declare module 'qrcode' {
  type QRCodeOptions = {
    type?: 'png';
    errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
    margin?: number;
    width?: number;
  };

  const QRCode: {
    toBuffer(text: string, options?: QRCodeOptions): Promise<Buffer>;
  };

  export default QRCode;
}
