use async_trait::async_trait;
use chrono::{DateTime, Utc};
use haread_models::{ConflictStrategy, HareadResult, SyncReport};

/// Resolves a record-level conflict between a local timestamp and remote timestamp.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ConflictWinner {
    Local,
    Remote,
}

pub fn resolve_timestamp_conflict(
    local_updated_at: DateTime<Utc>,
    remote_updated_at: DateTime<Utc>,
    strategy: ConflictStrategy,
) -> ConflictWinner {
    match strategy {
        ConflictStrategy::PreferLocal => ConflictWinner::Local,
        ConflictStrategy::PreferCloud => ConflictWinner::Remote,
        ConflictStrategy::LastWriteWins => {
            if local_updated_at >= remote_updated_at {
                ConflictWinner::Local
            } else {
                ConflictWinner::Remote
            }
        }
    }
}

/// Abstract remote object storage for large book binaries (Cloudflare R2 / S3 / WebDAV / Local Folder).
#[async_trait]
pub trait RemoteObjectStore: Send + Sync {
    async fn put_object(&self, key: &str, bytes: Vec<u8>, content_type: &str) -> HareadResult<()>;
    async fn get_object(&self, key: &str) -> HareadResult<Vec<u8>>;
    async fn delete_object(&self, key: &str) -> HareadResult<()>;
    async fn list_prefix(&self, prefix: &str) -> HareadResult<Vec<String>>;
}

/// High-level metadata delta sync engine (Local SQLite <-> haread Gateway <-> PostgreSQL).
#[derive(Debug, Clone)]
pub struct DeltaSyncConfig {
    pub api_base_url: String,
    pub conflict_strategy: ConflictStrategy,
}

pub struct DeltaSyncEngine {
    config: DeltaSyncConfig,
}

impl DeltaSyncEngine {
    pub fn new(config: DeltaSyncConfig) -> Self {
        Self { config }
    }

    pub fn config(&self) -> &DeltaSyncConfig {
        &self.config
    }

    /// Runs a delta sync cycle against the haread Gateway API (wired in Phase 3).
    pub async fn sync_now(&self, _access_token: &str) -> HareadResult<SyncReport> {
        Ok(SyncReport {
            pushed_records: 0,
            pulled_records: 0,
            conflicts_resolved: 0,
            synced_at: Some(Utc::now()),
            status_message: "Delta sync engine initialized".to_string(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Duration;

    #[test]
    fn resolves_lww_conflicts_accurately() {
        let t1 = Utc::now();
        let t2 = t1 + Duration::seconds(10);

        assert_eq!(
            resolve_timestamp_conflict(t2, t1, ConflictStrategy::LastWriteWins),
            ConflictWinner::Local
        );
        assert_eq!(
            resolve_timestamp_conflict(t1, t2, ConflictStrategy::LastWriteWins),
            ConflictWinner::Remote
        );
        assert_eq!(
            resolve_timestamp_conflict(t1, t2, ConflictStrategy::PreferLocal),
            ConflictWinner::Local
        );
    }
}
