// cloudinary.js
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const multer = require('multer');

cloudinary.config({
  cloud_name: 'dxaooh0kz',
  api_key: '497775383967458',
  api_secret: 'PesKWI4uEZhpnM_Mkx56XyfBwiQ',
});

const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'avatars',
    allowed_formats: ['jpg', 'png', 'jpeg'],
    transformation: [{ width: 500, height: 500, crop: 'limit' }],
    secure: true
  },
});

const upload = multer({ storage });
module.exports = { cloudinary, upload };
