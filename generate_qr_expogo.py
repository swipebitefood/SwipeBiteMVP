#!/usr/bin/env python3
import qrcode
import os

# Proper Expo Go deep link using the ngrok tunnel
# Format: exp://[tunnel-url] (without https://)
expo_url = "exp://dish-swiper.ngrok.io"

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
print(f"🔗 Expo Deep Link: {expo_url}")
print(f"🌐 This will open directly in Expo Go app!")
