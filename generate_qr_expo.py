#!/usr/bin/env python3
import qrcode
import os

# Expo Go deep link format
# This will open the app in Expo Go using the preview URL
expo_url = "exp://dish-swiper-1.preview.emergentagent.com:443"

# Generate QR code
qr = qrcode.QRCode(
    version=1,
    error_correction=qrcode.constants.ERROR_CORRECT_H,
    box_size=10,
    border=4,
)
qr.add_data(expo_url)
qr.make(fit=True)

# Create an image
img = qr.make_image(fill_color="#FF5A42", back_color="white")

# Save to public directory
output_path = "/app/frontend/public/qr-code.png"
img.save(output_path)

print(f"✅ Expo Go QR code generated successfully!")
print(f"📍 Saved to: {output_path}")
print(f"🔗 Expo URL: {expo_url}")
print(f"🌐 Access QR at: https://foodmatch-10.preview.emergentagent.com/qr-code.png")
