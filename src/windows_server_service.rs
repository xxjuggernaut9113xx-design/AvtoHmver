use crate::Cli;
use std::ffi::c_void;
use std::io;
use std::ptr;
use std::sync::{Mutex, OnceLock};
use tokio_util::sync::CancellationToken;
use windows_sys::core::w;
use windows_sys::Win32::Foundation::{ERROR_CALL_NOT_IMPLEMENTED, ERROR_SERVICE_SPECIFIC_ERROR};
use windows_sys::Win32::System::Services::*;

const NAME: *const u16 = w!("AvtoHmverServer");
static ARGUMENTS: Mutex<Option<Cli>> = Mutex::new(None);
static STOP: OnceLock<CancellationToken> = OnceLock::new();

pub fn dispatch(cli: Cli) -> anyhow::Result<()> {
    *ARGUMENTS.lock().expect("service argument lock") = Some(cli);
    let table = [
        SERVICE_TABLE_ENTRYW {
            lpServiceName: NAME.cast_mut(),
            lpServiceProc: Some(service_main),
        },
        SERVICE_TABLE_ENTRYW::default(),
    ];
    // SCM holds the dispatcher call until the service has stopped.
    if unsafe { StartServiceCtrlDispatcherW(table.as_ptr()) } == 0 {
        return Err(io::Error::last_os_error().into());
    }
    Ok(())
}

unsafe extern "system" fn control(event: u32, _: u32, _: *mut c_void, _: *mut c_void) -> u32 {
    match event {
        SERVICE_CONTROL_STOP | SERVICE_CONTROL_SHUTDOWN => {
            if let Some(stop) = STOP.get() {
                stop.cancel();
            }
            0
        }
        SERVICE_CONTROL_INTERROGATE => 0,
        _ => ERROR_CALL_NOT_IMPLEMENTED,
    }
}

unsafe extern "system" fn service_main(_: u32, _: *mut *mut u16) {
    let stop = STOP.get_or_init(CancellationToken::new);
    let handle = unsafe { RegisterServiceCtrlHandlerExW(NAME, Some(control), ptr::null()) };
    if handle.is_null() {
        return;
    }

    let result = std::panic::catch_unwind(|| -> anyhow::Result<()> {
        status(handle, SERVICE_START_PENDING, false)?;
        let cli = ARGUMENTS
            .lock()
            .expect("service argument lock")
            .take()
            .ok_or_else(|| anyhow::anyhow!("Missing Windows Server service arguments"))?;
        tokio::runtime::Runtime::new()?.block_on(crate::run(
            cli,
            || status(handle, SERVICE_RUNNING, false).map_err(Into::into),
            async {
                stop.cancelled().await;
                let _ = status(handle, SERVICE_STOP_PENDING, false);
            },
        ))
    });
    let _ = status(handle, SERVICE_STOPPED, !matches!(result, Ok(Ok(()))));
}

fn status(handle: SERVICE_STATUS_HANDLE, state: u32, failed: bool) -> io::Result<()> {
    let pending = matches!(state, SERVICE_START_PENDING | SERVICE_STOP_PENDING);
    let status = SERVICE_STATUS {
        dwServiceType: SERVICE_WIN32_OWN_PROCESS,
        dwCurrentState: state,
        dwControlsAccepted: if state == SERVICE_RUNNING {
            SERVICE_ACCEPT_STOP | SERVICE_ACCEPT_SHUTDOWN
        } else {
            0
        },
        dwWin32ExitCode: if failed {
            ERROR_SERVICE_SPECIFIC_ERROR
        } else {
            0
        },
        dwServiceSpecificExitCode: u32::from(failed),
        dwCheckPoint: u32::from(pending),
        dwWaitHint: if pending { 30_000 } else { 0 },
    };
    if unsafe { SetServiceStatus(handle, &status) } == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}
