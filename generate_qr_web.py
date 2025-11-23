#!/usr/bin/env python3
import qrcode
import os

# Use the direct web URL - Expo Go can open web apps too
web_url = "https://foodmatch-10.preview.emergentagent.com"

# Generate QR code
qr = qrcode.QRCode(
    version=1,
    error_correction=qrcode.constants.ERROR_CORRECT_H,
    box_size=10,
    border=4,
)
qr.add_data(web_url)
qr.make(fit=True)

# Create an image
img = qr.make_image(fill_color="#FF5A42", back_color="white")

# Save to public directory
output_path = "/app/frontend/public/qr-code.png"
img.save(output_path)

print(f"✅ QR code generated successfully!")
print(f"📍 Saved to: {output_path}")
print(f"🔗 URL: {web_url}")
print(f"🌐 This will open in mobile browser (works on all devices)")
