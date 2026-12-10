//! Media & object storage infrastructure clients (Cloudinary for covers, Cloudflare R2 for book binaries).

pub mod cloudinary;

pub use cloudinary::{CloudinaryClient, CoverStoragePort};
