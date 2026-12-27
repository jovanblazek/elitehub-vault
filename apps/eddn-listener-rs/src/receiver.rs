use std::{io::Read, thread};

use flate2::read::ZlibDecoder;
use serde_json::Value;
use tokio::sync::mpsc;

use crate::Error;

/// Holds several minutes of EDDN traffic, so a Redis outage does not lose messages.
const BUFFERED_FRAMES: usize = 5_000;

/// Uses a separate thread, because libzmq blocks. libzmq reconnects by itself.
pub fn subscribe(url: &str) -> Result<mpsc::Receiver<Vec<u8>>, Error> {
    let socket = zmq::Context::new().socket(zmq::SUB)?;
    socket.connect(url)?;
    socket.set_subscribe(b"")?;

    let (sender, receiver) = mpsc::channel(BUFFERED_FRAMES);
    thread::spawn(move || {
        loop {
            match socket.recv_bytes(0) {
                Ok(frame) => {
                    if sender.blocking_send(frame).is_err() {
                        return;
                    }
                }
                Err(zmq::Error::EINTR) => {}
                Err(error) => {
                    tracing::error!(%error, "[EDDN Listener] ZeroMQ receive failed");
                    return;
                }
            }
        }
    });
    Ok(receiver)
}

pub fn decode(frame: &[u8]) -> Result<Value, Error> {
    let mut json = Vec::new();
    ZlibDecoder::new(frame).read_to_end(&mut json)?;
    Ok(serde_json::from_slice(&json)?)
}
