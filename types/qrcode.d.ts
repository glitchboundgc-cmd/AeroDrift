declare module "qrcode" {
  type QrColor = {
    dark?: string;
    light?: string;
  };

  type QrOptions = {
    margin?: number;
    width?: number;
    errorCorrectionLevel?: "L" | "M" | "Q" | "H";
    color?: QrColor;
  };

  const QRCode: {
    toDataURL(text: string, options?: QrOptions): Promise<string>;
  };

  export default QRCode;
}
