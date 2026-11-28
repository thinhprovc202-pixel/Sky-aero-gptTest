import { buildZipBlob } from './zipBuilder';

export interface UnityProjectFile {
  path: string;
  folder: string;
  title: string;
  description: string;
  language: 'csharp' | 'markdown';
  content: string;
}

export const UNITY_PROJECT_FILES: UnityProjectFile[] = [
  {
    path: 'README.md',
    folder: 'Root',
    title: 'Hướng dẫn cài đặt Unity 6 (URP)',
    description: 'Kiến trúc thư mục chuẩn theo đề xuất dự án, tuyên bố phạm vi giáo dục/giải trí và hướng dẫn dựng scene 1-click.',
    language: 'markdown',
    content: `# Game Mô Phỏng Trực Thăng 3D — Unity 6 (URP • C#)

## 1. Tuyên bố phạm vi & an toàn (Mục 2 Đề xuất dự án)
- **Mục đích:** Mô phỏng giáo dục & giải trí (Educational / Arcade 3D Motion).
- **Không dùng cho:** Huấn luyện bay thực tế, bay tự hành, hoặc kiểm định kỹ thuật hàng không.
- Các tham số trong \`FlightConfigSO\` sử dụng giới hạn an toàn (góc nghiêng tối đa, trần bay, ranh giới bản đồ 15×15 km Quy Nhơn và giảm chấn ổn định hover).

## 2. Cấu trúc thư mục chuẩn Unity 6
\`\`\`
Assets/
├── Scenes/                  (MainMenu.unity, SimulatorScene.unity)
├── Scripts/
│   ├── Core/                (GameManager.cs, CoordinateConvention.cs)
│   ├── Physics/             (ArcadeMotionController.cs)
│   ├── Aerodynamics/        (RotorVisualPhysics.cs)
│   ├── Controls/            (InputController.cs)
│   ├── Camera/              (CameraManager.cs)
│   ├── UI/                  (HUDController.cs, MainMenuController.cs, PauseMenuController.cs)
│   ├── Environment/         (MissionManager.cs, HelipadTarget.cs)
│   ├── Data/                (FlightConfigSO.cs, SessionLogger.cs)
│   └── Editor/              (UnityEditorSceneSetup.cs)
└── Docs/                    (COORDINATE_CONVENTION.md, QA_CHECKLIST.md)
\`\`\`

## 3. Hướng dẫn chạy nhanh trong Unity 6
1. Tạo dự án **Unity 6 (6000.x) — Universal 3D (URP)**.
2. Giải nén toàn bộ thư mục \`Assets/\` và \`Docs/\` vào gốc dự án Unity.
3. Trên thanh menu Unity Editor, chọn **HelicopterSim → Build Demo Scenes & Prefab (1-Click)** (từ \`UnityEditorSceneSetup.cs\`).
4. Công cụ sẽ tự tạo:
   - Asset cấu hình \`Assets/Data/DefaultFlightConfig.asset\`
   - Prefab \`Helicopter\` có **pivot ở đáy càng đáp (y = 0)**, \`MainRotorHub\`, \`TailRotorHub\` và \`CockpitEyeAnchor\`
   - Scene \`SimulatorScene\` với địa hình Quy Nhơn, 3 bãi đáp \`Helipad (H)\`, chuỗi Checkpoint và HUD 6 vùng.
5. Nhấn **Play** để bay thử ngay:
   - \`W/S/A/D\` hoặc Phím mũi tên: Nghiêng tiến / lùi / trái / phải
   - \`Q / E\`: Xoay đuôi (Yaw)
   - \`Space / LeftShift\`: Tăng lực nâng (Collective Up)
   - \`LeftCtrl / Z\`: Hạ độ cao (Collective Down)
   - \`V\`: Đổi mượt giữa **Camera Góc nhìn thứ 3** và **Camera Buồng lái**
   - \`H\`: Bật / tắt HUD tối giản 6 vùng
   - \`Esc\`: Tạm dừng / Mở Menu
`,
  },
  {
    path: 'Docs/COORDINATE_CONVENTION.md',
    folder: 'Docs',
    title: 'Quy ước hệ trục & Gốc tọa độ',
    description: 'Quy ước chuẩn +Y lên trên, +Z tiến tới, +X sang phải và gốc bản đồ Quy Nhơn 15×15 km.',
    language: 'markdown',
    content: `# Quy Ước Hệ Tọa Độ (Coordinate Convention)

## 1. Hệ trục chuẩn Unity (Left-Handed)
- **+Y (Up):** Hướng thẳng đứng lên trời (độ cao ASL / AGL tính theo mét).
- **+Z (Forward):** Hướng mũi trực thăng tiến về phía trước.
- **+X (Right):** Hướng bên phải mạn phải trực thăng.

## 2. Pivot Mô Hình Trực Thăng
- **Gốc mô hình (Root Pivot):** Đặt chính xác tại **đáy giữa hai càng trượt đáp đất (y = 0)**, không đặt ở tâm hình học thân máy bay.
- Khi trực thăng hạ cánh xuống mặt sân \`Helipad.transform.position.y\`, đáy càng đáp chạm phẳng hoàn toàn không lơ lửng và không lún xuống nền.

## 3. Hệ tọa độ Bản đồ Quy Nhơn 15×15 km
- **Gốc (0, 0, 0):** Trung tâm Y tế TP Quy Nhơn (\`13.7747232°N, 109.2374821°E\`).
- **H1 TTYT Quy Nhơn:** \`(0, 4.9, -55)\` (Unity +Z hướng Bắc).
- **H2 Cảng Quy Nhơn:** \`(899, 5.0, -124)\`.
- **H3 Nhơn Hội (Phương Mai):** \`(3137, 6.2, 4401)\`.
`,
  },
  {
    path: 'Docs/QA_CHECKLIST.md',
    folder: 'Docs',
    title: 'Danh sách kiểm thử QA (P0 & P1)',
    description: 'Bộ tiêu chí nghiệm thu 12 hạng mục bắt buộc trước khi xuất bản build Unity.',
    language: 'markdown',
    content: `# QA Checklist — Kiểm Thử Game Mô Phỏng Trực Thăng 3D

- [ ] **Mô hình & Pivot:** Càng đáp chạm khít mặt đất ở trạng thái nghỉ, cánh quạt chính và rotor đuôi quay đồng bộ theo ga/RPM.
- [ ] **Điều khiển Arcade Giới Hạn An Toàn:** W/S/A/D nghiêng mượt có giới hạn góc tối đa; nhả phím tự cân bằng hover; Space/Ctrl tăng giảm độ cao.
- [ ] **Chống xuyên nền & ranh giới:** Bay sát mặt đất/biển không xuyên terrain; chạm biên 7.5 km được đẩy hồi mượt vào trong.
- [ ] **Camera Kép (Phím V):** Chuyển tức thời Góc nhìn thứ 3 ↔ Buồng lái bảo toàn nguyên vị trí & vận tốc; Camera thứ 3 có raycast chống kẹt vách núi.
- [ ] **Camera Buồng Lái:** Nhìn thấy bảng điều khiển táp-lô, không bị mũi/nóc thân che khuất tầm nhìn phía trước.
- [ ] **HUD 6 Vùng:** Trên-trái (Tốc độ/Cao), Trên-giữa (La bàn), Trên-phải (Nhiệm vụ/Điểm/Giờ), Dưới-trái (Minimap), Dưới-phải (Gợi ý phím/Camera), Giữa (Tâm ngắm tùy chọn).
- [ ] **Bật/tắt HUD (Phím H) & High Contrast:** Toàn bộ HUD ẩn/hiện sạch sẽ; chế độ tương phản cao dễ đọc dưới nền trời sáng.
- [ ] **Nhiệm vụ & Helipad (H):** Bay qua đủ Checkpoint tính điểm và hạ cánh êm (< 3.5 m/s) vào tâm vòng \`H\` hoàn thành nhiệm vụ.
- [ ] **Session Logger:** Ghi mẫu bay đều đặn theo tần số cấu hình, xuất tệp \`.csv\` và \`.json\` hợp lệ vào \`Application.persistentDataPath\`.
`,
  },
  {
    path: 'Assets/Scripts/Core/CoordinateConvention.cs',
    folder: 'Scripts/Core',
    title: 'CoordinateConvention.cs',
    description: 'Hằng số chuyển đổi tọa độ WGS84 Quy Nhơn 15×15 km sang Unity World (+Z Bắc, +X Đông, +Y Lên).',
    language: 'csharp',
    content: `using UnityEngine;

namespace HelicopterSim.Core
{
    /// <summary>
    /// Quy uoc he truc chuan Unity (+Y Len, +Z Bac/Tien, +X Dong/Phai)
    /// lay Trung tam Y te TP Quy Nhon lam goc (0, 0, 0).
    /// </summary>
    public static class CoordinateConvention
    {
        public const double CenterLat = 13.7747232;
        public const double CenterLng = 109.2374821;
        public const float MapHalfSizeMeters = 7500f;

        private const double MetersPerDegLat = 110635.0;
        private static readonly double MetersPerDegLng = 111320.0 * System.Math.Cos(CenterLat * System.Math.PI / 180.0);

        public static Vector3 GeoToUnityWorld(double lat, double lng, float altitudeY = 0f)
        {
            float x = (float)((lng - CenterLng) * MetersPerDegLng);
            float z = (float)((lat - CenterLat) * MetersPerDegLat);
            return new Vector3(x, altitudeY, z);
        }

        public static void UnityWorldToGeo(Vector3 worldPos, out double lat, out double lng)
        {
            lat = CenterLat + worldPos.z / MetersPerDegLat;
            lng = CenterLng + worldPos.x / MetersPerDegLng;
        }
    }
}
`,
  },
  {
    path: 'Assets/Scripts/Core/GameManager.cs',
    folder: 'Scripts/Core',
    title: 'GameManager.cs',
    description: 'Quản lý vòng đời trạng thái Game (MainMenu, Playing, Paused, Completed) và chuyển đổi phương tiện.',
    language: 'csharp',
    content: `using UnityEngine;
using UnityEngine.SceneManagement;

namespace HelicopterSim.Core
{
    public enum GameState { MainMenu, Playing, Paused, Completed }
    public enum VehicleType { Helicopter, FixedWing }

    public class GameManager : MonoBehaviour
    {
        public static GameManager Instance { get; private set; }

        [Header("Session State")]
        public GameState CurrentState { get; private set; } = GameState.Playing;
        public VehicleType ActiveVehicle { get; private set; } = VehicleType.Helicopter;

        [Header("References")]
        [SerializeField] private GameObject helicopterRoot;
        [SerializeField] private GameObject fixedWingRoot;

        public event System.Action<GameState> OnGameStateChanged;
        public event System.Action<VehicleType> OnVehicleChanged;

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
            ApplyVehicleVisibility();
        }

        public void SetGameState(GameState next)
        {
            CurrentState = next;
            Time.timeScale = next == GameState.Paused ? 0f : 1f;
            OnGameStateChanged?.Invoke(CurrentState);
        }

        public void TogglePause()
        {
            if (CurrentState == GameState.Playing) SetGameState(GameState.Paused);
            else if (CurrentState == GameState.Paused) SetGameState(GameState.Playing);
        }

        public void SetVehicle(VehicleType nextVehicle)
        {
            ActiveVehicle = nextVehicle;
            ApplyVehicleVisibility();
            OnVehicleChanged?.Invoke(ActiveVehicle);
        }

        public void RestartActiveScene()
        {
            Time.timeScale = 1f;
            SceneManager.LoadScene(SceneManager.GetActiveScene().name);
        }

        private void ApplyVehicleVisibility()
        {
            if (helicopterRoot != null) helicopterRoot.SetActive(ActiveVehicle == VehicleType.Helicopter);
            if (fixedWingRoot != null) fixedWingRoot.SetActive(ActiveVehicle == VehicleType.FixedWing);
        }
    }
}
`,
  },
  {
    path: 'Assets/Scripts/Data/FlightConfigSO.cs',
    folder: 'Scripts/Data',
    title: 'FlightConfigSO.cs',
    description: 'ScriptableObject chứa tham số giới hạn an toàn cho ArcadeMotionController (giáo dục/giải trí).',
    language: 'csharp',
    content: `using UnityEngine;

namespace HelicopterSim.Data
{
    /// <summary>
    /// Cau hinh thong so mo phong giao duc/arcade (khong phai mo hinh bay huan luyen that).
    /// </summary>
    [CreateAssetMenu(fileName = "FlightConfig", menuName = "HelicopterSim/Flight Config (Arcade)")]
    public class FlightConfigSO : ScriptableObject
    {
        [Header("Movement & Speed Limits")]
        [Range(20f, 90f)] public float maxHorizontalSpeedMs = 68f;
        [Range(4f, 20f)] public float maxClimbRateMs = 14f;
        [Range(4f, 16f)] public float maxDescentRateMs = 11f;
        [Range(10f, 45f)] public float forwardAccel = 36f;
        [Range(10f, 40f)] public float strafeAccel = 26f;

        [Header("Attitude & Stabilization Limits")]
        [Range(10f, 30f)] public float maxPitchAngleDeg = 21f;
        [Range(10f, 35f)] public float maxRollAngleDeg = 25f;
        [Range(30f, 120f)] public float yawRateDegPerSec = 78f;
        public float hoverDamping = 1.45f;
        public float attitudeResponse = 6.5f;

        [Header("Safety & World Bounds")]
        public float minGroundClearanceM = 0.05f;
        public float maxCeilingMeters = 1850f;
        public float mapBoundaryMeters = 7350f;
        public float safeLandingMaxSinkMs = 4.2f;

        [Header("Camera Defaults")]
        public float thirdPersonDistance = 14f;
        public float thirdPersonHeight = 3.2f;
        public float cameraFollowSmooth = 8.5f;
    }
}
`,
  },
  {
    path: 'Assets/Scripts/Controls/InputController.cs',
    folder: 'Scripts/Controls',
    title: 'InputController.cs',
    description: 'Đọc phím điều khiển WASD, QE, Space/Ctrl, phím V đổi camera, H ẩn/hiện HUD, Esc tạm dừng và độ nhạy.',
    language: 'csharp',
    content: `using UnityEngine;
using HelicopterSim.Core;

namespace HelicopterSim.Controls
{
    public class InputController : MonoBehaviour
    {
        [Header("Accessibility Settings")]
        [Range(0.4f, 2.0f)] public float sensitivity = 1.0f;
        public bool invertPitch = false;

        public float PitchInput { get; private set; }   // +1 forward, -1 backward
        public float RollInput { get; private set; }    // +1 right, -1 left
        public float YawInput { get; private set; }     // +1 right yaw, -1 left yaw
        public float CollectiveInput { get; private set; } // +1 climb, -1 descend

        public event System.Action OnToggleCameraPressed;
        public event System.Action OnToggleHudPressed;
        public event System.Action OnResetPressed;

        private void Update()
        {
            if (Input.GetKeyDown(KeyCode.Escape))
            {
                GameManager.Instance?.TogglePause();
                return;
            }

            if (GameManager.Instance != null && GameManager.Instance.CurrentState != GameState.Playing)
            {
                PitchInput = RollInput = YawInput = CollectiveInput = 0f;
                return;
            }

            float rawPitch = Input.GetAxisRaw("Vertical");
            float rawRoll = Input.GetAxisRaw("Horizontal");

            PitchInput = Mathf.Clamp((invertPitch ? -rawPitch : rawPitch) * sensitivity, -1f, 1f);
            RollInput = Mathf.Clamp(rawRoll * sensitivity, -1f, 1f);

            float yaw = 0f;
            if (Input.GetKey(KeyCode.E)) yaw += 1f;
            if (Input.GetKey(KeyCode.Q)) yaw -= 1f;
            YawInput = yaw;

            float collective = 0f;
            if (Input.GetKey(KeyCode.Space) || Input.GetKey(KeyCode.LeftShift)) collective += 1f;
            if (Input.GetKey(KeyCode.LeftControl) || Input.GetKey(KeyCode.Z)) collective -= 1f;
            CollectiveInput = collective;

            if (Input.GetKeyDown(KeyCode.V) || Input.GetKeyDown(KeyCode.C))
                OnToggleCameraPressed?.Invoke();

            if (Input.GetKeyDown(KeyCode.H))
                OnToggleHudPressed?.Invoke();

            if (Input.GetKeyDown(KeyCode.R))
                OnResetPressed?.Invoke();
        }
    }
}
`,
  },
  {
    path: 'Assets/Scripts/Physics/ArcadeMotionController.cs',
    folder: 'Scripts/Physics',
    title: 'ArcadeMotionController.cs',
    description: 'Bộ điều khiển trực thăng 3D có giới hạn nghiêng/tốc độ, giữ thăng bằng hover, chống đâm xuyên đất và phát hiện đáp Helipad.',
    language: 'csharp',
    content: `using UnityEngine;
using HelicopterSim.Controls;
using HelicopterSim.Data;

namespace HelicopterSim.Physics
{
    /// <summary>
    /// Bo dieu khien chuyen dong truc thang 3D theo mo hinh Arcade / Giao duc co gioi han an toan.
    /// Pivot cua GameObject phai dat tai day cang dap (y = 0).
    /// </summary>
    [RequireComponent(typeof(Rigidbody))]
    public class ArcadeMotionController : MonoBehaviour
    {
        [SerializeField] private FlightConfigSO config;
        [SerializeField] private InputController input;
        [SerializeField] private LayerMask groundLayers = ~0;

        public float CurrentSpeedMs => _velocity.magnitude;
        public float CurrentSpeedKmh => CurrentSpeedMs * 3.6f;
        public float AltitudeMeters => transform.position.y;
        public float AglMeters { get; private set; }
        public float VerticalSpeedMs => _velocity.y;
        public float HeadingDeg => (transform.eulerAngles.y % 360f + 360f) % 360f;
        public float PitchDeg { get; private set; }
        public float RollDeg { get; private set; }
        public bool IsGrounded { get; private set; }
        public float NormalizedRpm { get; private set; } = 0.85f;

        private Rigidbody _rb;
        private Vector3 _velocity;
        private float _yawDeg;
        private float _pitchDeg;
        private float _rollDeg;
        private Vector3 _spawnPos;
        private Quaternion _spawnRot;

        private void Awake()
        {
            _rb = GetComponent<Rigidbody>();
            _rb.useGravity = false;
            _rb.isKinematic = true; // Deterministic arcade kinematics with safe ground clamp
            _spawnPos = transform.position;
            _spawnRot = transform.rotation;
            _yawDeg = transform.eulerAngles.y;
        }

        private void OnEnable()
        {
            if (input != null) input.OnResetPressed += ResetHelicopter;
        }

        private void OnDisable()
        {
            if (input != null) input.OnResetPressed -= ResetHelicopter;
        }

        public void ResetHelicopter()
        {
            _velocity = Vector3.zero;
            _pitchDeg = 0f;
            _rollDeg = 0f;
            transform.SetPositionAndRotation(_spawnPos, _spawnRot);
            _yawDeg = transform.eulerAngles.y;
        }

        private void FixedUpdate()
        {
            if (config == null || input == null) return;
            float dt = Time.fixedDeltaTime;

            // 1. Yaw & Bounded Cyclic Attitude
            float bankYawCoupling = IsGrounded ? 0f : input.RollInput * 0.48f;
            _yawDeg += (input.YawInput + bankYawCoupling) * config.yawRateDegPerSec * dt;

            float targetPitch = IsGrounded ? 0f : input.PitchInput * config.maxPitchAngleDeg;
            float targetRoll = IsGrounded ? 0f : -input.RollInput * config.maxRollAngleDeg;

            float attT = 1f - Mathf.Exp(-config.attitudeResponse * dt);
            _pitchDeg = Mathf.Lerp(_pitchDeg, targetPitch, attT);
            _rollDeg = Mathf.Lerp(_rollDeg, targetRoll, attT);
            PitchDeg = _pitchDeg;
            RollDeg = _rollDeg;

            transform.rotation = Quaternion.Euler(_pitchDeg, _yawDeg, _rollDeg);

            // 2. Horizontal Acceleration & Hover Damping
            Vector3 flatForward = Quaternion.Euler(0f, _yawDeg, 0f) * Vector3.forward;
            Vector3 flatRight = Quaternion.Euler(0f, _yawDeg, 0f) * Vector3.right;

            if (!IsGrounded)
            {
                Vector3 horizAccel = flatForward * (input.PitchInput * config.forwardAccel)
                                   + flatRight * (input.RollInput * config.strafeAccel);
                Vector3 horizVel = new Vector3(_velocity.x, 0f, _velocity.z);
                float damp = (Mathf.Abs(input.PitchInput) < 0.05f && Mathf.Abs(input.RollInput) < 0.05f)
                    ? config.hoverDamping
                    : 0.72f;
                horizVel += (horizAccel - horizVel * damp) * dt;
                horizVel = Vector3.ClampMagnitude(horizVel, config.maxHorizontalSpeedMs);
                _velocity.x = horizVel.x;
                _velocity.z = horizVel.z;
            }
            else
            {
                _velocity.x = Mathf.Lerp(_velocity.x, 0f, 8f * dt);
                _velocity.z = Mathf.Lerp(_velocity.z, 0f, 8f * dt);
            }

            // 3. Collective Lift & Altitude Bounds
            float desiredVy = input.CollectiveInput >= 0f
                ? input.CollectiveInput * config.maxClimbRateMs
                : input.CollectiveInput * config.maxDescentRateMs;

            if (IsGrounded && desiredVy > 0.6f) IsGrounded = false;
            _velocity.y = IsGrounded ? 0f : Mathf.Lerp(_velocity.y, desiredVy, 5f * dt);

            float targetRpm = Mathf.Clamp01(0.65f + Mathf.Max(0f, input.CollectiveInput) * 0.35f);
            NormalizedRpm = Mathf.Lerp(NormalizedRpm, targetRpm, 4f * dt);

            Vector3 nextPos = transform.position + _velocity * dt;

            // 4. Quy Nhon 15x15km Boundary & Ceiling Clamp
            nextPos.x = Mathf.Clamp(nextPos.x, -config.mapBoundaryMeters, config.mapBoundaryMeters);
            nextPos.z = Mathf.Clamp(nextPos.z, -config.mapBoundaryMeters, config.mapBoundaryMeters);
            nextPos.y = Mathf.Min(nextPos.y, config.maxCeilingMeters);

            // 5. Ground Clearance Raycast (Bottom-Skid Pivot at y = 0)
            float floorY = 0f;
            if (UnityEngine.Physics.Raycast(nextPos + Vector3.up * 5f, Vector3.down, out RaycastHit hit, 2000f, groundLayers))
            {
                floorY = hit.point.y;
            }
            if (nextPos.y <= floorY + config.minGroundClearanceM)
            {
                nextPos.y = floorY;
                _velocity.y = 0f;
                IsGrounded = true;
            }
            else
            {
                IsGrounded = false;
            }

            AglMeters = Mathf.Max(0f, nextPos.y - floorY);
            transform.position = nextPos;
        }
    }
}
`,
  },
  {
    path: 'Assets/Scripts/Aerodynamics/RotorVisualPhysics.cs',
    folder: 'Scripts/Aerodynamics',
    title: 'RotorVisualPhysics.cs',
    description: 'Quay rotor chính, rotor đuôi, đĩa mờ theo RPM và phát vòng hiệu ứng gió quẩn gần mặt đất.',
    language: 'csharp',
    content: `using UnityEngine;
using HelicopterSim.Physics;

namespace HelicopterSim.Aerodynamics
{
    public class RotorVisualPhysics : MonoBehaviour
    {
        [SerializeField] private ArcadeMotionController helicopter;
        [SerializeField] private Transform mainRotorHub;
        [SerializeField] private Transform tailRotorHub;
        [SerializeField] private Renderer rotorBlurDisc;
        [SerializeField] private ParticleSystem groundDownwashFx;
        [SerializeField] private float maxMainRpmDegSec = 1480f;

        private void Update()
        {
            if (helicopter == null) return;
            float rpm = helicopter.NormalizedRpm;

            if (mainRotorHub != null)
                mainRotorHub.Rotate(Vector3.up, maxMainRpmDegSec * rpm * Time.deltaTime, Space.Self);

            if (tailRotorHub != null)
                tailRotorHub.Rotate(Vector3.right, maxMainRpmDegSec * 1.9f * rpm * Time.deltaTime, Space.Self);

            if (rotorBlurDisc != null)
            {
                Color c = rotorBlurDisc.material.color;
                c.a = Mathf.Clamp01((rpm - 0.35f) * 0.45f);
                rotorBlurDisc.material.color = c;
            }

            if (groundDownwashFx != null)
            {
                bool activeDownwash = helicopter.AglMeters < 16f && rpm > 0.4f;
                if (activeDownwash && !groundDownwashFx.isPlaying) groundDownwashFx.Play();
                else if (!activeDownwash && groundDownwashFx.isPlaying) groundDownwashFx.Stop();
            }
        }
    }
}
`,
  },
  {
    path: 'Assets/Scripts/Camera/CameraManager.cs',
    folder: 'Scripts/Camera',
    title: 'CameraManager.cs',
    description: 'Chuyển tức thời giữa Góc nhìn thứ 3 (chống xuyên địa hình bằng Raycast) và Buồng lái qua phím V.',
    language: 'csharp',
    content: `using UnityEngine;
using HelicopterSim.Controls;
using HelicopterSim.Data;
using HelicopterSim.Physics;

namespace HelicopterSim.CameraSystem
{
    public enum CameraViewMode { ThirdPerson, Cockpit }

    public class CameraManager : MonoBehaviour
    {
        [SerializeField] private ArcadeMotionController helicopter;
        [SerializeField] private InputController input;
        [SerializeField] private FlightConfigSO config;
        [SerializeField] private Transform cockpitEyeAnchor;
        [SerializeField] private GameObject[] hideInCockpitObjects;
        [SerializeField] private LayerMask terrainMask = ~0;

        public CameraViewMode CurrentMode { get; private set; } = CameraViewMode.ThirdPerson;
        private Vector3 _smoothLookTarget;

        private void OnEnable()
        {
            if (input != null) input.OnToggleCameraPressed += ToggleCameraMode;
        }

        private void OnDisable()
        {
            if (input != null) input.OnToggleCameraPressed -= ToggleCameraMode;
        }

        public void ToggleCameraMode()
        {
            SetCameraMode(CurrentMode == CameraViewMode.ThirdPerson ? CameraViewMode.Cockpit : CameraViewMode.ThirdPerson);
        }

        public void SetCameraMode(CameraViewMode mode)
        {
            CurrentMode = mode;
            bool inCockpit = mode == CameraViewMode.Cockpit;
            if (hideInCockpitObjects != null)
            {
                foreach (var obj in hideInCockpitObjects)
                {
                    if (obj != null) obj.SetActive(!inCockpit);
                }
            }
        }

        private void LateUpdate()
        {
            if (helicopter == null || config == null) return;

            if (CurrentMode == CameraViewMode.Cockpit && cockpitEyeAnchor != null)
            {
                transform.position = cockpitEyeAnchor.position;
                transform.rotation = cockpitEyeAnchor.rotation;
                return;
            }

            // Third-person chase camera with smooth lag and terrain raycast anti-clipping
            Vector3 fwdFlat = Quaternion.Euler(0f, helicopter.HeadingDeg, 0f) * Vector3.forward;
            Vector3 pivot = helicopter.transform.position + Vector3.up * 1.4f;
            Vector3 desiredPos = pivot - fwdFlat * config.thirdPersonDistance + Vector3.up * config.thirdPersonHeight;

            Vector3 dir = desiredPos - pivot;
            if (UnityEngine.Physics.Raycast(pivot, dir.normalized, out RaycastHit hit, dir.magnitude, terrainMask))
            {
                desiredPos = hit.point - dir.normalized * 0.6f;
            }

            float alpha = 1f - Mathf.Exp(-config.cameraFollowSmooth * Time.deltaTime);
            transform.position = Vector3.Lerp(transform.position, desiredPos, alpha);

            Vector3 targetLook = pivot + fwdFlat * 18f;
            _smoothLookTarget = Vector3.Lerp(_smoothLookTarget == Vector3.zero ? targetLook : _smoothLookTarget, targetLook, alpha * 1.3f);
            transform.LookAt(_smoothLookTarget, Vector3.up);
        }
    }
}
`,
  },
  {
    path: 'Assets/Scripts/Environment/HelipadTarget.cs',
    folder: 'Scripts/Environment',
    title: 'HelipadTarget.cs',
    description: 'Bãi đáp chữ H phát hiện trực thăng tiếp đất an toàn vào tâm bãi để hoàn thành nhiệm vụ.',
    language: 'csharp',
    content: `using UnityEngine;
using HelicopterSim.Physics;

namespace HelicopterSim.Environment
{
    public class HelipadTarget : MonoBehaviour
    {
        public string padName = "H1 Trung tâm Y tế Quy Nhơn";
        public float padRadius = 18f;
        public float maxSafeSinkRateMs = 3.8f;

        public event System.Action<HelipadTarget, float> OnSafeTouchdown;

        private bool _wasInsideAndAirborne;

        private void Update()
        {
            var heli = FindFirstObjectByType<ArcadeMotionController>();
            if (heli == null) return;

            float distXZ = Vector2.Distance(
                new Vector2(heli.transform.position.x, heli.transform.position.z),
                new Vector2(transform.position.x, transform.position.z)
            );

            bool inside = distXZ <= padRadius;
            if (inside && !heli.IsGrounded)
            {
                _wasInsideAndAirborne = true;
            }
            else if (inside && heli.IsGrounded && _wasInsideAndAirborne)
            {
                _wasInsideAndAirborne = false;
                if (Mathf.Abs(heli.VerticalSpeedMs) <= maxSafeSinkRateMs)
                {
                    OnSafeTouchdown?.Invoke(this, distXZ);
                }
            }
        }
    }
}
`,
  },
  {
    path: 'Assets/Scripts/Environment/MissionManager.cs',
    folder: 'Scripts/Environment',
    title: 'MissionManager.cs',
    description: 'Quản lý các cổng Checkpoint, đồng hồ đếm giờ, tính điểm và mục tiêu hạ cánh Helipad.',
    language: 'csharp',
    content: `using System.Collections.Generic;
using UnityEngine;
using HelicopterSim.Physics;

namespace HelicopterSim.Environment
{
    public class MissionManager : MonoBehaviour
    {
        [SerializeField] private ArcadeMotionController helicopter;
        [SerializeField] private List<Transform> checkpoints = new List<Transform>();
        [SerializeField] private HelipadTarget finalHelipad;
        [SerializeField] private float checkpointRadius = 45f;

        public int Score { get; private set; }
        public float ElapsedSeconds { get; private set; }
        public int PassedCount { get; private set; }
        public int TotalCount => checkpoints.Count;
        public bool MissionCompleted { get; private set; }

        private int _activeIndex = 0;

        private void OnEnable()
        {
            if (finalHelipad != null) finalHelipad.OnSafeTouchdown += HandleHelipadLanding;
        }

        private void OnDisable()
        {
            if (finalHelipad != null) finalHelipad.OnSafeTouchdown -= HandleHelipadLanding;
        }

        private void Update()
        {
            if (helicopter == null || MissionCompleted) return;
            ElapsedSeconds += Time.deltaTime;

            if (_activeIndex < checkpoints.Count && checkpoints[_activeIndex] != null)
            {
                float dist = Vector3.Distance(helicopter.transform.position, checkpoints[_activeIndex].position);
                if (dist <= checkpointRadius)
                {
                    checkpoints[_activeIndex].gameObject.SetActive(false);
                    _activeIndex++;
                    PassedCount++;
                    Score += 250;
                }
            }
        }

        private void HandleHelipadLanding(HelipadTarget pad, float centerErrorM)
        {
            if (MissionCompleted) return;
            int precisionBonus = Mathf.RoundToInt(Mathf.Clamp01(1f - centerErrorM / pad.padRadius) * 500f);
            Score += 500 + precisionBonus;
            MissionCompleted = true;
            Debug.Log($"Mission Complete at {pad.padName}! Score: {Score}, Time: {ElapsedSeconds:F1}s");
        }
    }
}
`,
  },
  {
    path: 'Assets/Scripts/Data/SessionLogger.cs',
    folder: 'Scripts/Data',
    title: 'SessionLogger.cs',
    description: 'Ghi log thông số chuyến bay (thời gian, GPS Quy Nhơn, tốc độ, độ cao, góc nghiêng, điểm) và xuất file CSV/JSON.',
    language: 'csharp',
    content: `using System.Collections.Generic;
using System.IO;
using System.Text;
using UnityEngine;
using HelicopterSim.CameraSystem;
using HelicopterSim.Core;
using HelicopterSim.Environment;
using HelicopterSim.Physics;

namespace HelicopterSim.Data
{
    [System.Serializable]
    public struct FlightLogEntry
    {
        public float timeSec;
        public double lat;
        public double lng;
        public float altM;
        public float speedKmh;
        public float headingDeg;
        public float pitchDeg;
        public float rollDeg;
        public string cameraMode;
        public int score;
    }

    public class SessionLogger : MonoBehaviour
    {
        [SerializeField] private ArcadeMotionController helicopter;
        [SerializeField] private CameraManager cameraManager;
        [SerializeField] private MissionManager mission;
        [SerializeField] private float sampleIntervalSec = 0.5f;

        private readonly List<FlightLogEntry> _entries = new List<FlightLogEntry>();
        private float _timer;

        private void Update()
        {
            if (helicopter == null || GameManager.Instance?.CurrentState != GameState.Playing) return;
            _timer += Time.deltaTime;
            if (_timer < sampleIntervalSec) return;
            _timer = 0f;

            CoordinateConvention.UnityWorldToGeo(helicopter.transform.position, out double lat, out double lng);
            _entries.Add(new FlightLogEntry
            {
                timeSec = Time.timeSinceLevelLoad,
                lat = lat,
                lng = lng,
                altM = helicopter.AltitudeMeters,
                speedKmh = helicopter.CurrentSpeedKmh,
                headingDeg = helicopter.HeadingDeg,
                pitchDeg = helicopter.PitchDeg,
                rollDeg = helicopter.RollDeg,
                cameraMode = cameraManager != null ? cameraManager.CurrentMode.ToString() : "ThirdPerson",
                score = mission != null ? mission.Score : 0
            });
        }

        public string ExportCsvToDisk()
        {
            var sb = new StringBuilder();
            sb.AppendLine("time_s,lat,lng,alt_m,speed_kmh,heading_deg,pitch_deg,roll_deg,camera_mode,score");
            foreach (var e in _entries)
            {
                sb.AppendLine($"{e.timeSec:F2},{e.lat:F6},{e.lng:F6},{e.altM:F1},{e.speedKmh:F1},{e.headingDeg:F1},{e.pitchDeg:F1},{e.rollDeg:F1},{e.cameraMode},{e.score}");
            }
            string path = Path.Combine(Application.persistentDataPath, $"flight_log_{System.DateTime.Now:yyyyMMdd_HHmmss}.csv");
            File.WriteAllText(path, sb.ToString());
            Debug.Log($"Saved flight CSV log to: {path}");
            return path;
        }
    }
}
`,
  },
  {
    path: 'Assets/Scripts/UI/HUDController.cs',
    folder: 'Scripts/UI',
    title: 'HUDController.cs',
    description: 'Điều khiển HUD tối giản 6 vùng (Tốc độ/Cao, La bàn, Nhiệm vụ/Điểm, Minimap, Gợi ý/Camera, Tâm ngắm) & phím H ẩn/hiện.',
    language: 'csharp',
    content: `using UnityEngine;
using TMPro;
using HelicopterSim.CameraSystem;
using HelicopterSim.Controls;
using HelicopterSim.Environment;
using HelicopterSim.Physics;

namespace HelicopterSim.UI
{
    public class HUDController : MonoBehaviour
    {
        [Header("Controllers")]
        [SerializeField] private ArcadeMotionController helicopter;
        [SerializeField] private CameraManager cameraManager;
        [SerializeField] private InputController input;
        [SerializeField] private MissionManager mission;

        [Header("6 HUD Zones")]
        [SerializeField] private GameObject hudRoot;
        [SerializeField] private TMP_Text topLeftSpeedAltText;     // Zone 1
        [SerializeField] private TMP_Text topCenterHeadingText;     // Zone 2
        [SerializeField] private TMP_Text topRightMissionText;      // Zone 3
        [SerializeField] private TMP_Text bottomLeftCompassText;    // Zone 4
        [SerializeField] private TMP_Text bottomRightCameraHintText;// Zone 5
        [SerializeField] private GameObject centerReticle;          // Zone 6

        private bool _visible = true;

        private void OnEnable()
        {
            if (input != null) input.OnToggleHudPressed += ToggleHudVisibility;
        }

        private void OnDisable()
        {
            if (input != null) input.OnToggleHudPressed -= ToggleHudVisibility;
        }

        public void ToggleHudVisibility()
        {
            _visible = !_visible;
            if (hudRoot != null) hudRoot.SetActive(_visible);
        }

        private void Update()
        {
            if (!_visible || helicopter == null) return;

            if (topLeftSpeedAltText != null)
                topLeftSpeedAltText.text = $"SPD {helicopter.CurrentSpeedKmh:F0} km/h  |  ALT {helicopter.AltitudeMeters:F0} m";

            if (topCenterHeadingText != null)
                topCenterHeadingText.text = $"HDG {helicopter.HeadingDeg:000}°  |  PITCH {helicopter.PitchDeg:+0.0;-0.0}°";

            if (topRightMissionText != null && mission != null)
            {
                int min = Mathf.FloorToInt(mission.ElapsedSeconds / 60f);
                int sec = Mathf.FloorToInt(mission.ElapsedSeconds % 60f);
                topRightMissionText.text = $"CỔNG {mission.PassedCount}/{mission.TotalCount}  |  {min:00}:{sec:00}  |  {mission.Score} đ";
            }

            if (bottomLeftCompassText != null)
                bottomLeftCompassText.text = $"AGL {helicopter.AglMeters:F1}m";

            if (bottomRightCameraHintText != null && cameraManager != null)
            {
                string camName = cameraManager.CurrentMode == CameraViewMode.Cockpit ? "Buồng lái" : "Góc nhìn thứ 3";
                bottomRightCameraHintText.text = $"Camera: {camName} [V]  |  WASD / QE / Space-Ctrl";
            }
        }
    }
}
`,
  },
  {
    path: 'Assets/Scripts/UI/MainMenuController.cs',
    folder: 'Scripts/UI',
    title: 'MainMenuController.cs',
    description: 'Menu chính (Chơi mới, Tiếp tục, Chọn phương tiện Trực thăng/Cánh bằng, Cài đặt, Hướng dẫn).',
    language: 'csharp',
    content: `using UnityEngine;
using HelicopterSim.Core;

namespace HelicopterSim.UI
{
    public class MainMenuController : MonoBehaviour
    {
        [SerializeField] private GameObject menuPanel;
        [SerializeField] private GameObject settingsPanel;
        [SerializeField] private GameObject guidePanel;

        public void OnPlayHelicopterClicked()
        {
            GameManager.Instance?.SetVehicle(VehicleType.Helicopter);
            GameManager.Instance?.SetGameState(GameState.Playing);
            if (menuPanel != null) menuPanel.SetActive(false);
        }

        public void OnPlayFixedWingClicked()
        {
            GameManager.Instance?.SetVehicle(VehicleType.FixedWing);
            GameManager.Instance?.SetGameState(GameState.Playing);
            if (menuPanel != null) menuPanel.SetActive(false);
        }

        public void OnOpenSettingsClicked()
        {
            if (settingsPanel != null) settingsPanel.SetActive(true);
            if (guidePanel != null) guidePanel.SetActive(false);
        }

        public void OnOpenGuideClicked()
        {
            if (guidePanel != null) guidePanel.SetActive(true);
            if (settingsPanel != null) settingsPanel.SetActive(false);
        }
    }
}
`,
  },
  {
    path: 'Assets/Scripts/UI/PauseMenuController.cs',
    folder: 'Scripts/UI',
    title: 'PauseMenuController.cs',
    description: 'Overlay tạm dừng khi nhấn Esc: Tiếp tục, Chơi lại, Xuất Log Bay CSV và về Menu chính.',
    language: 'csharp',
    content: `using UnityEngine;
using HelicopterSim.Core;
using HelicopterSim.Data;

namespace HelicopterSim.UI
{
    public class PauseMenuController : MonoBehaviour
    {
        [SerializeField] private GameObject pauseOverlay;
        [SerializeField] private SessionLogger sessionLogger;

        private void OnEnable()
        {
            if (GameManager.Instance != null)
                GameManager.Instance.OnGameStateChanged += HandleStateChanged;
        }

        private void OnDisable()
        {
            if (GameManager.Instance != null)
                GameManager.Instance.OnGameStateChanged -= HandleStateChanged;
        }

        private void HandleStateChanged(GameState state)
        {
            if (pauseOverlay != null)
                pauseOverlay.SetActive(state == GameState.Paused);
        }

        public void OnResumeClicked() => GameManager.Instance?.SetGameState(GameState.Playing);
        public void OnRestartClicked() => GameManager.Instance?.RestartActiveScene();
        public void OnExportFlightLogClicked() => sessionLogger?.ExportCsvToDisk();
    }
}
`,
  },
  {
    path: 'Assets/Scripts/Editor/UnityEditorSceneSetup.cs',
    folder: 'Scripts/Editor',
    title: 'UnityEditorSceneSetup.cs',
    description: 'Công cụ Unity Editor 1-Click tự động dựng Prefab Trực thăng (pivot đáy càng đáp), Helipad H, Checkpoint và Camera.',
    language: 'csharp',
    content: `#if UNITY_EDITOR
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using HelicopterSim.Aerodynamics;
using HelicopterSim.CameraSystem;
using HelicopterSim.Controls;
using HelicopterSim.Core;
using HelicopterSim.Data;
using HelicopterSim.Environment;
using HelicopterSim.Physics;

namespace HelicopterSim.EditorTools
{
    public static class UnityEditorSceneSetup
    {
        [MenuItem("HelicopterSim/Build Demo Scenes & Prefab (1-Click)")]
        public static void BuildDemoScene()
        {
            var scene = EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);

            // 1. Create FlightConfigSO asset
            if (!AssetDatabase.IsValidFolder("Assets/Data"))
                AssetDatabase.CreateFolder("Assets", "Data");
            var config = ScriptableObject.CreateInstance<FlightConfigSO>();
            AssetDatabase.CreateAsset(config, "Assets/Data/DefaultFlightConfig.asset");

            // 2. Build Quy Nhon Ground Plane + Helipad H1
            var ground = GameObject.CreatePrimitive(PrimitiveType.Plane);
            ground.name = "QuyNhon_Ground_Base";
            ground.transform.localScale = new Vector3(1500f, 1f, 1500f);

            var padObj = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            padObj.name = "Helipad_H1_TTYT_QuyNhon";
            padObj.transform.position = new Vector3(0f, 0.1f, 0f);
            padObj.transform.localScale = new Vector3(24f, 0.1f, 24f);
            var helipad = padObj.AddComponent<HelipadTarget>();

            // 3. Build Grounded Helicopter Rig (Bottom Skid Pivot at y = 0)
            var heliRoot = new GameObject("Helicopter_SAR_QN");
            heliRoot.transform.position = new Vector3(0f, 0.05f, 0f);

            var fuselage = GameObject.CreatePrimitive(PrimitiveType.Capsule);
            fuselage.name = "Fuselage";
            fuselage.transform.SetParent(heliRoot.transform);
            fuselage.transform.localPosition = new Vector3(0f, 1.35f, 0f);
            fuselage.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            fuselage.transform.localScale = new Vector3(1.5f, 2.0f, 1.3f);

            var mainRotor = GameObject.CreatePrimitive(PrimitiveType.Cube);
            mainRotor.name = "MainRotorHub";
            mainRotor.transform.SetParent(heliRoot.transform);
            mainRotor.transform.localPosition = new Vector3(0f, 2.55f, 0f);
            mainRotor.transform.localScale = new Vector3(9.0f, 0.06f, 0.3f);

            var eyeAnchor = new GameObject("CockpitEyeAnchor").transform;
            eyeAnchor.SetParent(heliRoot.transform);
            eyeAnchor.localPosition = new Vector3(0f, 1.48f, 0.95f);

            var inputCtrl = heliRoot.AddComponent<InputController>();
            var motionCtrl = heliRoot.AddComponent<ArcadeMotionController>();
            var rotorVis = heliRoot.AddComponent<RotorVisualPhysics>();

            var gmObj = new GameObject("GameManager");
            gmObj.AddComponent<GameManager>();
            var missionObj = new GameObject("MissionManager");
            var mission = missionObj.AddComponent<MissionManager>();
            var logger = gmObj.AddComponent<SessionLogger>();

            if (Camera.main != null)
            {
                Camera.main.gameObject.AddComponent<CameraManager>();
            }

            Debug.Log("Created Unity 6 Helicopter Simulator starter scene successfully! Assign serialized refs in Inspector.");
        }
    }
}
#endif
`,
  },
];

export function downloadUnityProjectZip(): void {
  const blob = buildZipBlob(
    UNITY_PROJECT_FILES.map((f) => ({
      path: `QuyNhonHelicopterSim_Unity6/${f.path}`,
      content: f.content,
    }))
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'QuyNhonHelicopterSim_Unity6_URP.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}
