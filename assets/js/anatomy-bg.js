  
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
    import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
    import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
    import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
    import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
    import { loadNIR8Anatomy } from './anatomy-model.js';
    import { REAL, REAL2 } from './anatomy-data.js';

    // ---- Background-mode shims: the original explorer UI is not used, so every
    // lookup of one of its elements gets a detached stand-in div instead.
    const BG = { running: false, raf: 0, last: 0, paused: false, auto: false, settleUntil: 0, warm: 0, gaps: [], level: 0 };
    let SAVED_ANIM = null; try { SAVED_ANIM = localStorage.getItem('nir8.bg.anim'); } catch (e) {}
    BG.paused = SAVED_ANIM === '0' || (SAVED_ANIM === null && matchMedia('(prefers-reduced-motion: reduce)').matches);
    // Too slow for this device? First drop the glow + resolution, then pause on a still frame.
    function bgWatch(now, gap) {
      if (window.__nir8NoWatch || now < BG.warm) { BG.gaps.length = 0; return; }
      BG.gaps.push(gap);
      if (BG.gaps.length < 60) return;
      const mean = BG.gaps.reduce((a, b) => a + b, 0) / BG.gaps.length; BG.gaps.length = 0;
      if (mean < 55) return;                       // slower than ~18 fps
      if (BG.level === 0) {
        BG.level = 1; bloomPass.enabled = false; renderer.setPixelRatio(1); composer.setPixelRatio(1);
        renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); BG.warm = now + 2000;
      } else { BG.paused = true; BG.auto = true; BG.settleUntil = now + 400; bgSyncBtn(); }
    }
    function bgKick() { if (!webglContainer.classList.contains('on')) return; BG.settleUntil = performance.now() + 400; if (!BG.running) { BG.running = true; if (!BG.raf) animate(); } }
    const STUB_ROOT = document.createElement('div');
    const STUBS = {};
    const $ = (id) => document.getElementById(id) || STUBS[id] || (STUBS[id] = STUB_ROOT.appendChild(document.createElement('div')));
    const LOW_POWER = matchMedia('(max-width: 820px)').matches || (navigator.hardwareConcurrency || 8) <= 4;

    // =========================================================================
    // 1. COMPLETE PHARMACOLOGY & 3D SIMULATION DATASET (10 MEDICATIONS)
    // =========================================================================
    const MEDICATIONS = [
      {
        id: 'valacyclovir',
        name: 'Valacyclovir',
        pronounce: '/val-ay-SYE-kloe-veer/',
        drugClass: 'Antiviral (Herpes Simplex, Shingles / VZV)',
        category: 'Blood & Antiviral',
        organShort: 'Dermatomal Nerves',
        targetSite: 'Thoracic Dermatomal Nerves & Skin Barrier',
        nickname: 'The Bug Blocker',
        eli5: 'Stops sneaky viruses (like the ones that cause cold sores or shingles) from making copies of themselves so they cannot bother you anymore.',
        clinical: 'Converted to acyclovir, phosphorylated by viral thymidine kinase, and inhibits viral DNA polymerase via chain termination.',
        beforeText: 'Untreated: Hexagonal viral capsids replicate rapidly along the thoracic dermatome nerve fibers.',
        afterText: 'Active Dose: Cyan antiviral shield barriers deploy across the dermatome, halting viral DNA replication.',
        color: '#2dd4bf',
        hex: 0x2dd4bf,
        pinPos: [0.44, 1.18, 0.24],
        camPos: [1.55, 1.25, 2.35],
        camTarget: [0.22, 1.15, 0.05],
        simType: 'valacyclovir'
      },
      {
        id: 'gabapentin',
        name: 'Gabapentin',
        pronounce: '/gab-uh-PEN-tin/',
        drugClass: 'Anticonvulsant / Neuropathic Pain Agent',
        category: 'Brain & Nerves',
        organShort: 'Spinal Cord & Nerves',
        targetSite: 'Spinal Cord Dorsal Horn & Peripheral Nerves',
        nickname: 'The Nerve Whisperer',
        eli5: 'Sometimes the body’s tiny wires (nerves) send mixed-up pain signals or get too excited. This medicine calms those wires down so you feel less pain or tingling.',
        clinical: 'Binds to the α2δ-1 subunit of voltage-gated calcium channels in the CNS, reducing excitatory neurotransmitter release.',
        beforeText: 'Untreated: Erratic red-orange hyper-excitable pain spikes race up the spinal cord and peripheral nerves.',
        afterText: 'Active Dose: Overactive nerve firing is dampened into slow, calm, steady teal neural pulses.',
        color: '#a78bfa',
        hex: 0xa78bfa,
        pinPos: [0.0, 0.92, -0.15],
        camPos: [-1.45, 1.05, 2.25],
        camTarget: [0.0, 0.95, -0.05],
        simType: 'gabapentin'
      },
      {
        id: 'levetiracetam',
        name: 'Levetiracetam',
        pronounce: '/lee-ve-tye-RA-se-tam/',
        drugClass: 'Anticonvulsant (Epilepsy / Seizures)',
        category: 'Brain & Nerves',
        organShort: 'Cerebral Cortex',
        targetSite: 'Cerebral Cortex (SV2A Synaptic Vesicles)',
        nickname: 'The Brain Peacekeeper',
        eli5: 'Keeps the electrical signals in the brain calm and steady so there are no sudden electrical "storms" (seizures).',
        clinical: 'Binds to synaptic vesicle glycoprotein SV2A, modulating neurotransmitter release and preventing hypersynchronous cortical firing.',
        beforeText: 'Untreated: Chaotic, high-frequency electrical seizure storms flash unpredictably across both brain hemispheres.',
        afterText: 'Active Dose: Cortical electrical activity synchronizes into peaceful, low-amplitude rhythmic waves.',
        color: '#818cf8',
        hex: 0x818cf8,
        pinPos: [-0.15, 2.28, 0.04],
        camPos: [-1.15, 2.38, 1.85],
        camTarget: [0.0, 2.22, 0.02],
        simType: 'levetiracetam'
      },
      {
        id: 'eltrombopag',
        name: 'Eltrombopag',
        pronounce: '/el-TROM-boe-pag/',
        drugClass: 'Thrombopoietin (TPO) Receptor Agonist',
        category: 'Blood & Antiviral',
        organShort: 'Bone Marrow',
        targetSite: 'Femur & Pelvis Bone Marrow (Megakaryocytes)',
        nickname: 'The Bandaid Builder',
        eli5: 'Inside your blood are tiny helpers called platelets that rush to plug up cuts. This medicine tells your bone marrow to make more of those helpers so you do not bruise or bleed easily.',
        clinical: 'Activates transmembrane domain of the thrombopoietin receptor (c-Mpl), stimulating megakaryocyte proliferation and platelet production.',
        beforeText: 'Untreated: Sparse platelet output from the bone marrow leaves circulating platelet counts low.',
        afterText: 'Active Dose: Bone marrow megakaryocytes glow brightly, multiplying golden platelet discs into circulation.',
        color: '#fbbf24',
        hex: 0xfbbf24,
        pinPos: [-0.21, -0.18, 0.04],
        camPos: [-1.35, 0.05, 2.25],
        camTarget: [-0.15, -0.15, 0.0],
        simType: 'eltrombopag'
      },
      {
        id: 'rosuvastatin',
        name: 'Rosuvastatin',
        pronounce: '/roe-SOO-va-stat-in/',
        drugClass: 'HMG-CoA Reductase Inhibitor (Statin)',
        category: 'Heart & Vessels',
        organShort: 'Liver & Arteries',
        targetSite: 'Hepatocytes (Liver) & Arterial Lumen',
        nickname: 'The Pipe Cleaner',
        eli5: 'Stops your body from making too much sticky fat (cholesterol) so your blood tubes stay clean and open.',
        clinical: 'Competitively inhibits hepatic HMG-CoA reductase, upregulating LDL receptors and clearing atherogenic LDL cholesterol from blood vessels.',
        beforeText: 'Untreated: Sticky yellow LDL lipid plaques accumulate along the hepatic and aortic vessel walls.',
        afterText: 'Active Dose: Hepatic cholesterol synthesis drops; yellow plaques dissolve to restore clean arterial walls.',
        color: '#38bdf8',
        hex: 0x38bdf8,
        pinPos: [-0.18, 0.78, 0.14],
        camPos: [-1.35, 0.92, 2.15],
        camTarget: [-0.08, 0.82, 0.04],
        simType: 'rosuvastatin'
      },
      {
        id: 'amlodipine',
        name: 'Amlodipine',
        pronounce: '/am-LOH-di-peen/',
        drugClass: 'Antihypertensive (Dihydropyridine CCB)',
        category: 'Heart & Vessels',
        organShort: 'Heart & Arteries',
        targetSite: 'Arterial Smooth Muscle & Coronary Vessels',
        nickname: 'The Tube Relaxer',
        eli5: 'Helps the walls of your blood tubes relax and widen, making it much easier for your heart to pump blood without pushing too hard.',
        clinical: 'Blocks L-type calcium channels in vascular smooth muscle, decreasing peripheral vascular resistance and blood pressure.',
        beforeText: 'Untreated: Constricted arterial lumen creates turbulent, high-pressure strain on the heart.',
        afterText: 'Active Dose: Vascular smooth muscle dilates visibly, allowing smooth, low-resistance laminar blood flow.',
        color: '#fb7185',
        hex: 0xfb7185,
        pinPos: [0.09, 1.24, 0.14],
        camPos: [1.3, 1.32, 2.05],
        camTarget: [0.04, 1.2, 0.04],
        simType: 'amlodipine'
      },
      {
        id: 'perindopril',
        name: 'Perindopril',
        pronounce: '/per-IN-doe-pril/',
        drugClass: 'Antihypertensive (ACE Inhibitor)',
        category: 'Heart & Vessels',
        organShort: 'Systemic Vessels',
        targetSite: 'Systemic Vascular Endothelium & Heart',
        nickname: 'The Pressure Lowerer',
        eli5: 'Blocks a chemical that squeezes your blood tubes tight, keeping your blood flowing gently and smoothly.',
        clinical: 'Inhibits Angiotensin-Converting Enzyme (ACE), preventing Angiotensin-II vasoconstriction and reducing cardiac afterload.',
        beforeText: 'Untreated: Angiotensin-II spikes clamp down around systemic vessels, elevating vascular tension.',
        afterText: 'Active Dose: Constricting spikes vanish; systemic vessels relax and cardiac workload eases.',
        color: '#f43f5e',
        hex: 0xf43f5e,
        pinPos: [0.03, 0.56, 0.07],
        camPos: [1.45, 0.78, 2.25],
        camTarget: [0.02, 0.72, 0.03],
        simType: 'perindopril'
      },
      {
        id: 'sertraline',
        name: 'Sertraline',
        pronounce: '/SER-tra-leen/',
        drugClass: 'Antidepressant (SSRI)',
        category: 'Mood & Focus',
        organShort: 'Limbic Synapses',
        targetSite: 'Limbic System Serotonergic Synapses',
        nickname: 'The Mood Helper',
        eli5: 'Helps the brain hold onto more of its "feel-good" messenger chemicals, making big feelings of sadness or worry easier to handle.',
        clinical: 'Selectively blocks presynaptic serotonin reuptake transporters (SERT), increasing synaptic serotonin availability.',
        beforeText: 'Untreated: Serotonin messenger spheres are rapidly reabsorbed before illuminating limbic receptors.',
        afterText: 'Active Dose: Reuptake is blocked; glowing serotonin messengers linger and illuminate limbic pathways.',
        color: '#34d399',
        hex: 0x34d399,
        pinPos: [0.14, 2.18, 0.04],
        camPos: [1.15, 2.32, 1.85],
        camTarget: [0.0, 2.2, 0.02],
        simType: 'sertraline'
      },
      {
        id: 'citalopram',
        name: 'Citalopram',
        pronounce: '/sye-TAL-oh-pram/',
        drugClass: 'Antidepressant (SSRI)',
        category: 'Mood & Focus',
        organShort: 'Serotonin Tracts',
        targetSite: 'Bilateral Cerebral Serotonergic Pathways',
        nickname: 'The Mood Helper’s Cousin',
        eli5: 'Does the exact same job as Sertraline—keeping "feel-good" messengers around in the brain to help keep moods balanced and calm.',
        clinical: 'Highly selective serotonin reuptake inhibitor enhancing serotonergic neurotransmission across cortical-limbic circuits.',
        beforeText: 'Untreated: Dimmed bilateral serotonergic pathways show sluggish mood-regulating signal transmission.',
        afterText: 'Active Dose: Warm golden-amber serotonergic tracts light up steadily across both cerebral hemispheres.',
        color: '#fbbf24',
        hex: 0xfbbf24,
        pinPos: [-0.11, 2.15, -0.05],
        camPos: [-1.1, 2.3, 1.9],
        camTarget: [0.0, 2.18, 0.0],
        simType: 'citalopram'
      },
      {
        id: 'guanfacine',
        name: 'Guanfacine',
        pronounce: '/GWAHN-fa-seen/',
        drugClass: 'Selective Alpha-2A Adrenergic Agonist',
        category: 'Mood & Focus',
        organShort: 'Prefrontal Cortex',
        targetSite: 'Prefrontal Cortex & Sympathetic Vasculature',
        nickname: 'The Focus & Chill Switch',
        eli5: 'Works like a volume knob in the brain that turns down static and "fight-or-flight" jitters so you can focus, while gently relaxing blood tubes.',
        clinical: 'Stimulates postsynaptic α2A-adrenoceptors in the prefrontal cortex to strengthen working memory and lowers central sympathetic outflow.',
        beforeText: 'Untreated: Scattered, noisy fight-or-flight static sparks disrupt prefrontal executive focus.',
        afterText: 'Active Dose: Static clears into a sharp, coherent prefrontal focus beam while vessel tension relaxes.',
        color: '#60a5fa',
        hex: 0x60a5fa,
        pinPos: [0.0, 2.24, 0.18],
        camPos: [0.75, 2.34, 1.82],
        camTarget: [0.0, 2.22, 0.05],
        simType: 'guanfacine'
      }
    ];

    // =========================================================================
    // 2. THREE.JS SCENE, POST-PROCESSING BLOOM & CSS2D RENDERER
    // =========================================================================
    const FACTS = {
      valacyclovir: { use: 'Cold sores, genital herpes, shingles.', watch: 'Stay well hydrated; dose is adjusted in kidney impairment.' },
      gabapentin: { use: 'Nerve pain (e.g. after shingles), some seizures.', watch: 'Drowsiness and dizziness; do not stop abruptly; kidney dosing.' },
      levetiracetam: { use: 'Focal, myoclonic and tonic-clonic seizures.', watch: 'Mood or irritability changes; do not stop abruptly.' },
      eltrombopag: { use: 'Immune thrombocytopenia, hepatitis C–related low platelets, aplastic anemia.', watch: 'Liver injury risk: regular liver tests are needed.' },
      rosuvastatin: { use: 'High LDL cholesterol; lowering cardiovascular risk.', watch: 'Unexplained muscle pain or weakness; liver enzyme checks.' },
      amlodipine: { use: 'High blood pressure, angina.', watch: 'Ankle swelling, flushing, dizziness.' },
      perindopril: { use: 'High blood pressure, heart failure, stable coronary disease.', watch: 'Dry cough, low BP, rare angioedema; avoid in pregnancy.' },
      sertraline: { use: 'Depression, OCD, panic, PTSD, social anxiety.', watch: 'Early mood changes or suicidal thoughts (esp. under 25); do not stop abruptly.' },
      citalopram: { use: 'Depression.', watch: 'Dose-related QT prolongation; do not stop abruptly.' },
      guanfacine: { use: 'ADHD (extended-release), sometimes blood pressure.', watch: 'Low BP, slow heart rate, sleepiness; do not stop abruptly.' }
    };
    const ORGAN_KEYS = ['leftHemi', 'rightHemi', 'marrowCore', 'liver', 'heart', 'aortaTube', 'spinalCord'];
    const BRAIN = ['leftHemi', 'rightHemi'];
    const ORGAN_MAP = {
      levetiracetam: BRAIN, sertraline: BRAIN, citalopram: BRAIN, guanfacine: BRAIN,
      eltrombopag: ['marrowCore'], rosuvastatin: ['liver'],
      amlodipine: ['heart', 'aortaTube'], perindopril: ['heart', 'aortaTube'],
      gabapentin: ['spinalCord'], valacyclovir: ['spinalCord']
    };
    const organBase = {};

    const webglContainer = document.getElementById('bgStage');
    const css2dContainer = document.createElement('div');

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0a1628, 0.045);

    const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 100);
    const CAM_PRESETS = {
      full: { pos: new THREE.Vector3(0, 1.1, 5.15), target: new THREE.Vector3(0, 0.92, 0) },
      brain: { pos: new THREE.Vector3(0.75, 2.32, 1.85), target: new THREE.Vector3(0, 2.2, 0.02) },
      chest: { pos: new THREE.Vector3(0.95, 1.32, 2.15), target: new THREE.Vector3(0.05, 1.22, 0.04) },
      abdomen: { pos: new THREE.Vector3(-0.95, 0.38, 2.35), target: new THREE.Vector3(-0.08, 0.35, 0.02) }
    };

    camera.position.copy(CAM_PRESETS.full.pos);

    const renderer = new THREE.WebGLRenderer({ antialias: !LOW_POWER, alpha: true, powerPreference: LOW_POWER ? 'low-power' : 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, LOW_POWER ? 1.25 : 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    webglContainer.appendChild(renderer.domElement);

    // CSS2DRenderer for crisp HTML anatomical labels
    const labelRenderer = new CSS2DRenderer();
    labelRenderer.setSize(window.innerWidth, window.innerHeight);
    css2dContainer.appendChild(labelRenderer.domElement);

    // Post-Processing Composer with Selective/Subtle UnrealBloomPass
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      1.05, // strength
      0.85, // radius
      0.55  // threshold so only emissive organs/nodes glow cleanly
    );
    composer.addPass(bloomPass);
    bloomPass.enabled = !LOW_POWER;

    // Smooth Damped OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.minDistance = 1.25;
    controls.maxDistance = 8.0;
    controls.maxPolarAngle = Math.PI * 0.85;
    controls.target.copy(CAM_PRESETS.full.target);
    controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    controls.autoRotateSpeed = 0.5;
    controls.enabled = false; // the background never captures input

    controls.addEventListener('start', () => {
      camAnim.active = false;
    });

    // Clinical Studio Lighting
    scene.add(new THREE.AmbientLight(0x1e3a5f, 0.9));
    const keyLight = new THREE.DirectionalLight(0x7dd3fc, 1.35);
    keyLight.position.set(2.5, 4.5, 3.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x2dd4bf, 0.95);
    rimLight.position.set(-3.5, 2.0, -3.0);
    scene.add(rimLight);

    const masterGroup = new THREE.Group();
    scene.add(masterGroup);

    // =========================================================================
    // 3. PROCEDURAL FRESNEL HOLOGRAPHIC HUMAN SILHOUETTE SHADER
    // =========================================================================
    const holoShaderUniforms = {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(0x0b2545) },
      uRimColor: { value: new THREE.Color(0x38bdf8) },
      uScanColor: { value: new THREE.Color(0x2dd4bf) }
    };

    const holoFresnelMaterial = new THREE.ShaderMaterial({
      uniforms: holoShaderUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vNormalWorld;
        varying vec3 vViewDir;
        varying vec3 vWorldPos;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldPos = worldPos.xyz;
          vNormalWorld = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uBaseColor;
        uniform vec3 uRimColor;
        uniform vec3 uScanColor;
        varying vec3 vNormalWorld;
        varying vec3 vViewDir;
        varying vec3 vWorldPos;

        void main() {
          float ndotv = abs(dot(normalize(vNormalWorld), normalize(vViewDir)));
          float fresnel = pow(1.0 - ndotv, 2.6);

          // Fine horizontal holographic scanlines + subtle vertical micro-grid
          float scanline = 0.85 + 0.15 * sin(vWorldPos.y * 95.0 - uTime * 2.5);
          float sweep = smoothstep(0.92, 1.0, sin(vWorldPos.y * 2.2 - uTime * 1.4));

          vec3 col = mix(uBaseColor, uRimColor, fresnel * 1.15);
          col += uScanColor * sweep * 0.25;
          col *= scanline;

          float alpha = clamp(0.05 + fresnel * 0.44 + sweep * 0.08, 0.04, 0.55);
          gl_FragColor = vec4(col, alpha);
        }
      `
    });

    function buildSculptedHumanBody() {
      const bodyGroup = new THREE.Group();

      // Sculpted Lathe Torso + Neck + Head Profile for smooth anatomical curves
      const torsoProfile = [
        new THREE.Vector2(0.001, 0.34), // Perineum / pelvic base
        new THREE.Vector2(0.24, 0.38),  // Lower pelvis
        new THREE.Vector2(0.31, 0.54),  // Iliac crest / hips
        new THREE.Vector2(0.26, 0.78),  // Waist
        new THREE.Vector2(0.30, 1.06),  // Lower ribcage
        new THREE.Vector2(0.36, 1.38),  // Chest / pectorals
        new THREE.Vector2(0.41, 1.62),  // Upper chest / clavicles
        new THREE.Vector2(0.22, 1.76),  // Trapezius slope
        new THREE.Vector2(0.115, 1.84), // Base of neck
        new THREE.Vector2(0.105, 1.98), // Upper neck
        new THREE.Vector2(0.16, 2.04),  // Jawline
        new THREE.Vector2(0.22, 2.16),  // Cheekbones
        new THREE.Vector2(0.235, 2.30), // Cranium
        new THREE.Vector2(0.18, 2.44),  // Upper skull
        new THREE.Vector2(0.001, 2.50)  // Crown
      ];
      const torsoGeo = new THREE.LatheGeometry(torsoProfile, 40);
      // Flatten depth slightly for realistic human proportions
      torsoGeo.scale(1.04, 1.0, 0.68);
      const torsoMesh = new THREE.Mesh(torsoGeo, holoFresnelMaterial);
      bodyGroup.add(torsoMesh);

      // Sculpted Limbs (Shoulders, Arms, Forearms, Thighs, Calves)
      function createTaperedLimb(rTop, rBot, len, pos, rot) {
        const geo = new THREE.CylinderGeometry(rTop, rBot, len, 22, 8, false);
        const mesh = new THREE.Mesh(geo, holoFresnelMaterial);
        mesh.position.set(...pos);
        mesh.rotation.set(...rot);
        bodyGroup.add(mesh);
      }

      [-1, 1].forEach((side) => {
        // Deltoid cap
        const delt = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 20), holoFresnelMaterial);
        delt.position.set(side * 0.44, 1.61, -0.01);
        delt.scale.set(1.0, 1.15, 0.9);
        bodyGroup.add(delt);

        // Upper arm
        createTaperedLimb(0.095, 0.078, 0.56, [side * 0.52, 1.32, 0.01], [0.04, 0, side * -0.15]);
        // Elbow joint
        const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.076, 16, 16), holoFresnelMaterial);
        elbow.position.set(side * 0.56, 1.03, 0.03);
        bodyGroup.add(elbow);
        // Forearm
        createTaperedLimb(0.076, 0.052, 0.52, [side * 0.62, 0.76, 0.08], [-0.16, 0, side * -0.11]);
        // Hand silhouette
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 14), holoFresnelMaterial);
        hand.position.set(side * 0.66, 0.47, 0.13);
        hand.scale.set(0.65, 1.45, 0.95);
        bodyGroup.add(hand);

        // Thigh
        createTaperedLimb(0.155, 0.112, 0.78, [side * 0.18, 0.02, 0.0], [0.02, 0, side * -0.04]);
        // Knee
        const knee = new THREE.Mesh(new THREE.SphereGeometry(0.108, 16, 16), holoFresnelMaterial);
        knee.position.set(side * 0.195, -0.38, 0.01);
        bodyGroup.add(knee);
        // Calf
        createTaperedLimb(0.108, 0.068, 0.78, [side * 0.205, -0.78, -0.01], [-0.02, 0, side * -0.015]);
        // Foot
        const foot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 14), holoFresnelMaterial);
        foot.position.set(side * 0.21, -1.21, 0.06);
        foot.scale.set(0.85, 0.55, 1.65);
        bodyGroup.add(foot);
      });

      // Holographic Floor Calibration Rings & Volumetric Dust Motes
      const floorGroup = new THREE.Group();
      floorGroup.position.y = -1.26;
      [0.65, 0.92, 1.25].forEach((radius, idx) => {
        const ringGeo = new THREE.RingGeometry(radius, radius + 0.012, 64);
        const ringMat = new THREE.MeshBasicMaterial({
          color: idx === 1 ? 0x2dd4bf : 0x38bdf8,
          transparent: true,
          opacity: 0.32 - idx * 0.07,
          side: THREE.DoubleSide
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        floorGroup.add(ring);
      });
      bodyGroup.add(floorGroup);

      masterGroup.add(bodyGroup);
    }

    // =========================================================================
    // 4. DETAILED INTERNAL 3D ORGANS & VASCULAR / NEURAL SYSTEMS
    // =========================================================================
    const anatomy = {};

    function buildDetailedOrgans() {
      // --- A. SCULPTED 3D BRAIN (Left/Right Hemispheres with Gyri Displacement, Cerebellum, Brainstem) ---
      const brainGroup = new THREE.Group();
      brainGroup.position.set(0, 2.24, 0.01);

      function createHemisphere(side) {
        const geo = new THREE.SphereGeometry(0.155, 36, 36);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const y = pos.getY(i);
          const z = pos.getZ(i);
          // Gyri / sulci cortical folding displacement
          const fold = Math.sin(x * 46.0) * Math.cos(y * 44.0) * Math.sin(z * 42.0) * 0.0085;
          pos.setXYZ(i, x + fold, y + fold, z + fold);
        }
        geo.computeVertexNormals();

        const mat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.55,
          roughness: 0.35,
          metalness: 0.1,
          transparent: true,
          opacity: 0.62
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(side * 0.068, 0.02, 0);
        mesh.scale.set(0.78, 0.92, 1.24);
        return mesh;
      }

      anatomy.leftHemi = createHemisphere(-1);
      anatomy.rightHemi = createHemisphere(1);
      brainGroup.add(anatomy.leftHemi, anatomy.rightHemi);

      // Cerebellum
      const cerebGeo = new THREE.SphereGeometry(0.085, 20, 20);
      const cerebMat = new THREE.MeshStandardMaterial({
        color: 0x60a5fa,
        emissive: 0x1d4ed8,
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.65
      });
      const cerebellum = new THREE.Mesh(cerebGeo, cerebMat);
      cerebellum.position.set(0, -0.08, -0.09);
      cerebellum.scale.set(1.25, 0.7, 0.85);
      brainGroup.add(cerebellum);

      // Brainstem
      const stemGeo = new THREE.CylinderGeometry(0.028, 0.022, 0.16, 14);
      const stem = new THREE.Mesh(stemGeo, cerebMat);
      stem.position.set(0, -0.14, -0.04);
      stem.rotation.x = 0.2;
      brainGroup.add(stem);

      // Internal Neural Synaptic Spline Pathways
      const brainSplineMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.65
      });
      const neuralCurves = [
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.06, -0.04, -0.08),
          new THREE.Vector3(-0.08, 0.06, 0.02),
          new THREE.Vector3(-0.05, 0.05, 0.14)
        ]),
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.06, -0.04, -0.08),
          new THREE.Vector3(0.08, 0.06, 0.02),
          new THREE.Vector3(0.05, 0.05, 0.14)
        ]),
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.08, 0.02, 0.04),
          new THREE.Vector3(0, 0.03, 0.05),
          new THREE.Vector3(0.08, 0.02, 0.04)
        ])
      ];
      anatomy.brainTracts = [];
      neuralCurves.forEach((curve) => {
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.0055, 6, false), brainSplineMat.clone());
        brainGroup.add(tube);
        anatomy.brainTracts.push(tube);
      });

      masterGroup.add(brainGroup);
      anatomy.brainGroup = brainGroup;

      // --- B. SPINAL CORD & PERIPHERAL NERVE FILAMENTS ---
      const nerveGroup = new THREE.Group();
      const spinalCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 2.08, -0.04),
        new THREE.Vector3(0, 1.75, -0.09),
        new THREE.Vector3(0, 1.32, -0.12),
        new THREE.Vector3(0, 0.85, -0.09),
        new THREE.Vector3(0, 0.44, -0.07)
      ]);
      const spinalMat = new THREE.MeshBasicMaterial({
        color: 0xa78bfa,
        transparent: true,
        opacity: 0.72
      });
      anatomy.spinalCord = new THREE.Mesh(new THREE.TubeGeometry(spinalCurve, 32, 0.017, 10, false), spinalMat);
      nerveGroup.add(anatomy.spinalCord);

      // Brachial, Thoracic Dermatome, & Sciatic Peripheral Nerves
      const peripheralPaths = [
        // Left & Right Arm Nerves
        [new THREE.Vector3(0, 1.72, -0.08), new THREE.Vector3(0.44, 1.61, -0.01), new THREE.Vector3(0.56, 1.03, 0.03), new THREE.Vector3(0.65, 0.52, 0.12)],
        [new THREE.Vector3(0, 1.72, -0.08), new THREE.Vector3(-0.44, 1.61, -0.01), new THREE.Vector3(-0.56, 1.03, 0.03), new THREE.Vector3(-0.65, 0.52, 0.12)],
        // Thoracic Dermatome Wrap (Target for Valacyclovir / Shingles)
        [new THREE.Vector3(0, 1.24, -0.11), new THREE.Vector3(0.28, 1.21, -0.04), new THREE.Vector3(0.36, 1.18, 0.12), new THREE.Vector3(0.22, 1.16, 0.22)],
        [new THREE.Vector3(0, 1.12, -0.11), new THREE.Vector3(0.27, 1.09, -0.03), new THREE.Vector3(0.34, 1.06, 0.12), new THREE.Vector3(0.20, 1.04, 0.21)],
        // Left & Right Leg / Sciatic Nerves
        [new THREE.Vector3(0, 0.48, -0.07), new THREE.Vector3(0.18, 0.12, -0.02), new THREE.Vector3(0.195, -0.38, 0.0), new THREE.Vector3(0.205, -1.05, 0.0)],
        [new THREE.Vector3(0, 0.48, -0.07), new THREE.Vector3(-0.18, 0.12, -0.02), new THREE.Vector3(-0.195, -0.38, 0.0), new THREE.Vector3(-0.205, -1.05, 0.0)]
      ];
      anatomy.peripheralNerves = [];
      peripheralPaths.forEach((pts) => {
        const curve = new THREE.CatmullRomCurve3(pts);
        const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.006, 6, false), spinalMat.clone());
        nerveGroup.add(mesh);
        anatomy.peripheralNerves.push({ mesh, curve });
      });

      masterGroup.add(nerveGroup);

      // --- C. ANATOMICALLY CONTOURED HEART & VASCULAR TREE ---
      const cardioGroup = new THREE.Group();

      // Sculpted Heart Chambers
      const heartGeo = new THREE.SphereGeometry(0.115, 28, 28);
      const hPos = heartGeo.attributes.position;
      for (let i = 0; i < hPos.count; i++) {
        let x = hPos.getX(i);
        let y = hPos.getY(i);
        let z = hPos.getZ(i);
        // Taper apex downward and slightly to the left
        if (y < 0) {
          const factor = 1.0 + y * 3.8;
          x *= Math.max(0.28, factor);
          z *= Math.max(0.28, factor);
          x += y * 0.22;
        }
        hPos.setXYZ(i, x, y * 1.28, z * 0.88);
      }
      heartGeo.computeVertexNormals();

      const heartMat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 0.78,
        roughness: 0.3,
        transparent: true,
        opacity: 0.82
      });
      anatomy.heart = new THREE.Mesh(heartGeo, heartMat);
      anatomy.heart.position.set(0.055, 1.26, 0.075);
      anatomy.heart.rotation.z = 0.22;
      cardioGroup.add(anatomy.heart);

      // Aortic Arch, Descending Aorta, Carotids, & Iliac/Femoral Arteries
      const vesselMat = new THREE.MeshStandardMaterial({
        color: 0xfb7185,
        emissive: 0xbe123c,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.55
      });

      const aortaCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.04, 1.32, 0.06),
        new THREE.Vector3(0.02, 1.48, 0.03),
        new THREE.Vector3(-0.02, 1.44, -0.01),
        new THREE.Vector3(-0.01, 1.05, 0.01),
        new THREE.Vector3(0.0, 0.54, 0.03)
      ]);
      anatomy.aortaTube = new THREE.Mesh(new THREE.TubeGeometry(aortaCurve, 32, 0.018, 12, false), vesselMat);
      cardioGroup.add(anatomy.aortaTube);

      // Carotid Arteries to Brain
      [-1, 1].forEach((side) => {
        const carCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.02, 1.46, 0.02),
          new THREE.Vector3(side * 0.055, 1.85, 0.02),
          new THREE.Vector3(side * 0.06, 2.14, 0.02)
        ]);
        cardioGroup.add(new THREE.Mesh(new THREE.TubeGeometry(carCurve, 16, 0.0085, 8, false), vesselMat));

        // Iliac / Femoral Arteries down legs
        const femCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.0, 0.54, 0.03),
          new THREE.Vector3(side * 0.12, 0.35, 0.03),
          new THREE.Vector3(side * 0.18, -0.15, 0.02),
          new THREE.Vector3(side * 0.20, -0.95, 0.01)
        ]);
        cardioGroup.add(new THREE.Mesh(new THREE.TubeGeometry(femCurve, 20, 0.01, 8, false), vesselMat));
      });

      masterGroup.add(cardioGroup);
      anatomy.aortaCurve = aortaCurve;

      // --- D. SCULPTED LIVER LOBE (Metabolic Cholesterol / Statin Target) ---
      const liverGeo = new THREE.SphereGeometry(0.145, 24, 24);
      const lPos = liverGeo.attributes.position;
      for (let i = 0; i < lPos.count; i++) {
        let x = lPos.getX(i);
        let y = lPos.getY(i);
        let z = lPos.getZ(i);
        // Wedge-like right/left hepatic lobe taper
        if (x > 0) y *= 0.62;
        lPos.setXYZ(i, x * 1.45, y * 0.75, z * 0.85);
      }
      liverGeo.computeVertexNormals();

      const liverMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0369a1,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.56
      });
      anatomy.liver = new THREE.Mesh(liverGeo, liverMat);
      anatomy.liver.position.set(-0.13, 0.85, 0.085);
      anatomy.liver.rotation.z = -0.18;
      masterGroup.add(anatomy.liver);

      // --- E. FEMUR & PELVIS BONE MARROW CORE (Eltrombopag Platelet Production) ---
      const boneGroup = new THREE.Group();
      const boneShellMat = new THREE.MeshBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.2
      });
      const marrowMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.72
      });

      // Left Femur Bone + Glowing Marrow Core (Highlighted Target)
      const femurShell = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.72, 16), boneShellMat);
      femurShell.position.set(-0.18, 0.02, 0.0);
      femurShell.rotation.z = 0.04;
      boneGroup.add(femurShell);

      anatomy.marrowCore = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.015, 0.64, 14), marrowMat);
      anatomy.marrowCore.position.copy(femurShell.position);
      anatomy.marrowCore.rotation.copy(femurShell.rotation);
      boneGroup.add(anatomy.marrowCore);

      masterGroup.add(boneGroup);

      // --- F. CONTINUOUS CIRCULATING BLOOD CORPUSCLES ---
      const bloodCount = 90;
      const bloodGeo = new THREE.BufferGeometry();
      const bloodPositions = new Float32Array(bloodCount * 3);
      const bloodOffsets = new Float32Array(bloodCount);
      for (let i = 0; i < bloodCount; i++) {
        bloodOffsets[i] = Math.random();
      }
      bloodGeo.setAttribute('position', new THREE.BufferAttribute(bloodPositions, 3));
      const bloodMat = new THREE.PointsMaterial({
        color: 0xfb7185,
        size: 0.024,
        transparent: true,
        opacity: 0.85
      });
      anatomy.bloodParticles = new THREE.Points(bloodGeo, bloodMat);
      anatomy.bloodOffsets = bloodOffsets;
      masterGroup.add(anatomy.bloodParticles);
    }

    // ===== Real anatomy (NIH 3D Visible Human meshes, simplified & embedded) =====
    // Isolate mode: show only the selected drug's organ (toggle with F or the toolbar button)
    const ISO = { on: true };
    const LAYSTATE = { bones: true, lungs: true, kidneys: false, gut: false, vessels: false };
    const LAYBTN = {};
    let PARTS = null, LAYERS = null, BODY = null;
    function buildRealAnatomy() {
      try {
        const b64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0)).buffer;
        const grp = new THREE.Group();
        grp.scale.setScalar(2.25); grp.position.set(0, 0.30, 0);
        const mk = (key, mat, src = REAL) => {
          const d = src[key], q = new Uint16Array(b64(d.p));
          const ix = d.w === 32 ? new Uint32Array(b64(d.i)) : new Uint16Array(b64(d.i));
          const pos = new Float32Array(q.length);
          for (let i = 0; i < q.length; i++) { const a = i % 3; pos[i] = d.min[a] + q[i] / 65535 * (d.max[a] - d.min[a]); }
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          g.setIndex(new THREE.BufferAttribute(ix, 1));
          g.computeVertexNormals(); g.computeBoundingBox();
          const c = g.boundingBox.getCenter(new THREE.Vector3());
          g.translate(-c.x, -c.y, -c.z);
          mat.side = THREE.DoubleSide;
          const m = new THREE.Mesh(g, mat); m.position.copy(c); grp.add(m); return m;
        };
        const old = { brain: anatomy.brainGroup, heart: anatomy.heart, liver: anatomy.liver, cord: anatomy.spinalCord };
        const mats = { brain: anatomy.leftHemi.material, heart: anatomy.heart.material, liver: anatomy.liver.material, cord: anatomy.spinalCord.material, marrow: anatomy.marrowCore.material };
        Object.values(old).forEach((o) => { o.visible = false; });
        anatomy.leftHemi = mk('brain', mats.brain);
        anatomy.heart = mk('heart', mats.heart);
        anatomy.liver = mk('liver', mats.liver);
        anatomy.spinalCord = mk('spine', mats.cord);
        const pelvisMesh = mk('pelvis', mats.marrow);
        mk('vessels', new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.2, depthWrite: false }));
        const lay = {};
        const L = (k, col, op) => mk(k, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false }), REAL2);
        lay.bones = L('bones', 0xcbd5e1, 0.22); lay.lungs = L('lungs', 0x60a5fa, 0.16);
        lay.kidneys = L('kidneys', 0xf59e0b, 0.35); lay.gut = L('gut', 0xfda4af, 0.14);
        lay.vessels = grp.children[grp.children.length - 5];
        ['kidneys', 'gut', 'vessels'].forEach((k) => { lay[k].visible = false; });
        const tb = $('btn-pins').parentElement;
        const isoBtn = document.createElement('button');
        isoBtn.className = 'hud-btn active'; isoBtn.id = 'btn-iso'; isoBtn.title = 'Show only the selected drug\'s organ (F)';
        isoBtn.innerHTML = '<span>🎯 Isolate</span>';
        isoBtn.addEventListener('click', () => setIso(!ISO.on));
        tb.appendChild(isoBtn);
        [['bones', '🦴 Spine'], ['lungs', '🫁 Lungs'], ['kidneys', 'Kidneys'], ['gut', 'Gut'], ['vessels', 'Vessels']].forEach(([k, label]) => {
          const b = document.createElement('button'); b.className = 'hud-btn'; b.innerHTML = '<span>' + label + '</span>';
          b.addEventListener('click', () => { if (ISO.on) setIso(false); LAYSTATE[k] = !LAYSTATE[k]; });
          LAYBTN[k] = b; tb.appendChild(b);
        });
        masterGroup.add(grp);
        LAYERS = lay;
        BODY = masterGroup.children.find((g) => g.isGroup && g.children.some((c) => c.material === holoFresnelMaterial)) || { visible: true };
        PARTS = {
          brain: [anatomy.leftHemi], heart: [anatomy.heart], liver: [anatomy.liver], pelvis: [pelvisMesh],
          cord: [anatomy.spinalCord], cardio: [old.heart.parent, anatomy.bloodParticles],
          nerves: [old.cord.parent], skel: [anatomy.marrowCore.parent]
        };
      } catch (err) { console.warn('Real anatomy failed, using procedural organs', err); }
    }

    buildSculptedHumanBody();
    buildDetailedOrgans();
    buildRealAnatomy();

    // Ambient volumetric dust motes
    const dustPos = new Float32Array(180 * 3);
    for (let i = 0; i < 180; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.8 + Math.random() * 1.6;
      dustPos.set([Math.cos(a) * r, -1.3 + Math.random() * 4.2, Math.sin(a) * r], i * 3);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0x7dd3fc, size: 0.012, transparent: true, opacity: 0.45, depthWrite: false }));
    scene.add(dust);

    // =========================================================================
    // 5. CUSTOM 3D MECHANISM-OF-ACTION (MoA) LIVE SIMULATIONS GROUP
    // =========================================================================
    const simGroup = new THREE.Group();
    masterGroup.add(simGroup);

    let REALISTIC_ANATOMY = null;
    let REALISTIC_SYSTEMS = {};
    const LEGACY_ANATOMY_NODES = masterGroup.children.filter((o) => o !== simGroup);
    loadNIR8Anatomy({ scale: 1.05, y: -0.08 }).then(({ root, systems }) => {
      REALISTIC_ANATOMY = root;
      REALISTIC_SYSTEMS = systems;
      LEGACY_ANATOMY_NODES.forEach((o) => { o.visible = false; });
      masterGroup.add(root);
      if (capDetail && !capDetail.querySelector('.model-credit')) {
        const credit = document.createElement('p');
        credit.className = 'model-credit';
        credit.textContent = '3D anatomy: BodyParts3D © DBCLS (CC BY 4.0), adapted by open-anatomy-3d (CC BY 4.0).';
        credit.style.cssText = 'font-size:10px;line-height:1.4;opacity:.72;margin:10px 0 0';
        capDetail.appendChild(credit);
      }
      applyIsolation();
    }).catch((err) => console.warn('Realistic calculator anatomy model could not load; retaining the existing model.', err));

    let simObjects = {};

    function clearSimulation() {
      while (simGroup.children.length > 0) {
        const child = simGroup.children[0];
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
          else child.material.dispose();
        }
        simGroup.remove(child);
      }
      simObjects = {};
    }

    function buildSimulationForDrug(med) {
      clearSimulation();

      // 1. VALACYCLOVIR: Hexagonal Viral Capsids vs. Antiviral Shield Barriers along Dermatome
      if (med.simType === 'valacyclovir') {
        const viruses = [];
        const shields = [];
        const hexGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.012, 6);
        hexGeo.rotateX(Math.PI / 2);

        for (let i = 0; i < 14; i++) {
          const angle = -0.3 + (i / 14) * 1.45;
          const y = 1.06 + (i % 2) * 0.12 + Math.sin(i) * 0.02;
          const x = Math.sin(angle) * 0.35;
          const z = Math.cos(angle) * 0.22;

          const vMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.9 });
          const vMesh = new THREE.Mesh(hexGeo, vMat);
          vMesh.position.set(x, y, z);
          vMesh.lookAt(0, y, 0);
          simGroup.add(vMesh);
          viruses.push({ mesh: vMesh, basePos: new THREE.Vector3(x, y, z), phase: i * 0.6 });

          // Antiviral Shield Ring
          const sGeo = new THREE.RingGeometry(0.028, 0.036, 6);
          const sMat = new THREE.MeshBasicMaterial({
            color: 0x2dd4bf,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85
          });
          const sMesh = new THREE.Mesh(sGeo, sMat);
          sMesh.position.set(x * 1.03, y, z * 1.03);
          sMesh.lookAt(0, y, 0);
          simGroup.add(sMesh);
          shields.push(sMesh);
        }
        simObjects = { type: 'valacyclovir', viruses, shields };
      }

      // 2. GABAPENTIN: Hyper-Excitable Pain Spikes vs. Calmed Spinal Pulses
      else if (med.simType === 'gabapentin') {
        const pulses = [];
        const geo = new THREE.SphereGeometry(0.022, 12, 12);
        for (let i = 0; i < 18; i++) {
          const mat = new THREE.MeshBasicMaterial({ color: 0xa78bfa });
          const mesh = new THREE.Mesh(geo, mat);
          simGroup.add(mesh);
          pulses.push({ mesh, t: i / 18, nerveIdx: i % 4 });
        }
        simObjects = { type: 'gabapentin', pulses };
      }

      // 3. LEVETIRACETAM: Chaotic Seizure Lightning Sparks vs. Synchronized Cortical Waves
      else if (med.simType === 'levetiracetam') {
        const nodes = [];
        const geo = new THREE.SphereGeometry(0.018, 10, 10);
        for (let i = 0; i < 22; i++) {
          const mat = new THREE.MeshBasicMaterial({ color: 0x818cf8 });
          const mesh = new THREE.Mesh(geo, mat);
          const side = i % 2 === 0 ? 1 : -1;
          mesh.position.set(
            side * (0.04 + Math.random() * 0.09),
            2.16 + Math.random() * 0.16,
            (Math.random() - 0.5) * 0.24
          );
          simGroup.add(mesh);
          nodes.push({ mesh, phase: Math.random() * Math.PI * 2 });
        }
        const waveRing = new THREE.Mesh(
          new THREE.RingGeometry(0.16, 0.175, 36),
          new THREE.MeshBasicMaterial({ color: 0x818cf8, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
        );
        waveRing.position.set(0, 2.25, 0.01);
        waveRing.rotation.x = Math.PI / 2;
        simGroup.add(waveRing);
        simObjects = { type: 'levetiracetam', nodes, waveRing };
      }

      // 4. ELTROMBOPAG: Golden Platelet Discs Multiplying from Bone Marrow
      else if (med.simType === 'eltrombopag') {
        const platelets = [];
        const discGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.006, 12);
        for (let i = 0; i < 28; i++) {
          const mat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92 });
          const mesh = new THREE.Mesh(discGeo, mat);
          simGroup.add(mesh);
          platelets.push({
            mesh,
            t: Math.random(),
            angle: Math.random() * Math.PI * 2,
            radius: 0.03 + Math.random() * 0.08
          });
        }
        simObjects = { type: 'eltrombopag', platelets };
      }

      // 5. ROSUVASTATIN: Yellow LDL Cholesterol Plaques Clearing from Liver & Aorta
      else if (med.simType === 'rosuvastatin') {
        const plaques = [];
        const pGeo = new THREE.DodecahedronGeometry(0.022, 0);
        for (let i = 0; i < 20; i++) {
          const mat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9 });
          const mesh = new THREE.Mesh(pGeo, mat);
          // Cluster around liver and descending aorta
          const inLiver = i < 10;
          const basePos = inLiver
            ? new THREE.Vector3(-0.13 + (Math.random() - 0.5) * 0.16, 0.85 + (Math.random() - 0.5) * 0.1, 0.09 + (Math.random() - 0.5) * 0.1)
            : new THREE.Vector3((Math.random() - 0.5) * 0.04, 0.65 + (i - 10) * 0.075, 0.025);
          mesh.position.copy(basePos);
          simGroup.add(mesh);
          plaques.push({ mesh, basePos });
        }
        simObjects = { type: 'rosuvastatin', plaques };
      }

      // 6. AMLODIPINE: Arterial Vasodilation Ring & Smooth Laminar Flow
      else if (med.simType === 'amlodipine') {
        const dilatorRings = [];
        for (let i = 0; i < 5; i++) {
          const rGeo = new THREE.TorusGeometry(0.045, 0.006, 10, 28);
          const rMat = new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.85 });
          const ring = new THREE.Mesh(rGeo, rMat);
          ring.position.set(-0.01, 0.72 + i * 0.14, 0.015);
          ring.rotation.x = Math.PI / 2;
          simGroup.add(ring);
          dilatorRings.push(ring);
        }
        simObjects = { type: 'amlodipine', dilatorRings };
      }

      // 7. PERINDOPRIL: Blocking Angiotensin-II Constricting Spikes around Vessels
      else if (med.simType === 'perindopril') {
        const spikes = [];
        const coneGeo = new THREE.ConeGeometry(0.015, 0.042, 6);
        for (let i = 0; i < 16; i++) {
          const mat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.9 });
          const mesh = new THREE.Mesh(coneGeo, mat);
          const y = 0.58 + (i % 8) * 0.1;
          const side = i < 8 ? 1 : -1;
          mesh.position.set(side * 0.055, y, 0.02);
          mesh.rotation.z = side * (Math.PI / 2);
          simGroup.add(mesh);
          spikes.push({ mesh, side, baseX: side * 0.055, y });
        }
        simObjects = { type: 'perindopril', spikes };
      }

      // 8 & 9. SERTRALINE / CITALOPRAM: Glowing Serotonin Messenger Spheres in Brain Synapses
      else if (med.simType === 'sertraline' || med.simType === 'citalopram') {
        const messengers = [];
        const sGeo = new THREE.SphereGeometry(0.014, 10, 10);
        const col = med.simType === 'sertraline' ? 0x34d399 : 0xfbbf24;
        for (let i = 0; i < 26; i++) {
          const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 });
          const mesh = new THREE.Mesh(sGeo, mat);
          const side = i % 2 === 0 ? 1 : -1;
          const basePos = new THREE.Vector3(
            side * (0.045 + Math.random() * 0.075),
            2.18 + Math.random() * 0.13,
            -0.06 + Math.random() * 0.18
          );
          mesh.position.copy(basePos);
          simGroup.add(mesh);
          messengers.push({ mesh, basePos, phase: Math.random() * Math.PI * 2 });
        }
        simObjects = { type: 'ssri', messengers };
      }

      // 10. GUANFACINE: Scattered Prefrontal Static vs. Coherent Focus Beam
      else if (med.simType === 'guanfacine') {
        const sparks = [];
        const spGeo = new THREE.OctahedronGeometry(0.013, 0);
        for (let i = 0; i < 24; i++) {
          const mat = new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.9 });
          const mesh = new THREE.Mesh(spGeo, mat);
          simGroup.add(mesh);
          sparks.push({
            mesh,
            noisePos: new THREE.Vector3((Math.random() - 0.5) * 0.24, 2.15 + Math.random() * 0.18, 0.04 + Math.random() * 0.16),
            focusPos: new THREE.Vector3((Math.random() - 0.5) * 0.03, 2.24 + (Math.random() - 0.5) * 0.03, 0.11 + (i / 24) * 0.12)
          });
        }
        // Prefrontal Focus Beam Cone
        const beamGeo = new THREE.CylinderGeometry(0.012, 0.045, 0.22, 16, 1, true);
        beamGeo.rotateX(Math.PI / 2);
        const beamMat = new THREE.MeshBasicMaterial({
          color: 0x60a5fa,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide
        });
        const focusBeam = new THREE.Mesh(beamGeo, beamMat);
        focusBeam.position.set(0, 2.24, 0.22);
        simGroup.add(focusBeam);
        simObjects = { type: 'guanfacine', sparks, focusBeam };
      }
    }

    // =========================================================================
    // 6. INTERACTIVE 3D PINS & CSS2D ANATOMICAL LABELS
    // =========================================================================
    const pinNodes = [];
    const clickableTargets = [];
    let activeMedIndex = 5; // Default: Amlodipine
    let isAfterDose = true;
    let activeCategory = 'all';
    let searchQuery = '';
    let showPins = false;

    // Expanding target pulse ring around selected pin
    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.045, 0.072, 32),
      new THREE.MeshBasicMaterial({ color: 0xfb7185, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    masterGroup.add(targetRing);

    MEDICATIONS.forEach((med, idx) => {
      // Glowing Inner Pin Sphere
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.034, 18, 18),
        new THREE.MeshBasicMaterial({ color: med.hex })
      );
      core.position.set(...med.pinPos);
      core.userData = { medIndex: idx };

      // Invisible larger hit sphere for effortless touch/mouse tapping
      const hitSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 12, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitSphere.position.copy(core.position);
      hitSphere.userData = { medIndex: idx };

      masterGroup.add(core, hitSphere);
      clickableTargets.push(core, hitSphere);

      // CSS2D Label with Leader Line
      const labelWrap = document.createElement('div');
      labelWrap.className = 'pin-label-wrap';
      labelWrap.style.color = med.color;
      labelWrap.innerHTML = `
        <span class="pin-leader-line"></span>
        <div class="pin-pill">
          <span class="pin-pill-dot"></span>
          <span>${med.name}</span>
        </div>
      `;
      labelWrap.addEventListener('click', (e) => {
        e.stopPropagation();
        selectDrug(idx, true);
      });

      const cssObj = new CSS2DObject(labelWrap);
      cssObj.position.copy(core.position);
      masterGroup.add(cssObj);

      pinNodes.push({ med, core, hitSphere, cssObj, labelWrap });
    });

    // =========================================================================
    // 7. CAMERA TRANSITION & UI SYNCHRONIZATION
    // =========================================================================
    const camAnim = {
      active: false,
      pos: new THREE.Vector3(),
      target: new THREE.Vector3()
    };

    function updateSimulatorUI() {
      const med = MEDICATIONS[activeMedIndex];
      updateCaption(med);
      const btnBefore = $('btn-moa-before');
      const btnAfter = $('btn-moa-after');
      const statusBadge = $('moa-status-badge');
      const caption = $('moa-caption');

      btnBefore.classList.toggle('active-before', !isAfterDose);
      btnAfter.classList.toggle('active-after', isAfterDose);

      if (isAfterDose) {
        statusBadge.textContent = 'AFTER DOSE';
        statusBadge.style.background = 'rgba(45, 212, 191, 0.2)';
        statusBadge.style.color = '#5eead4';
        caption.textContent = med.afterText;
      } else {
        statusBadge.textContent = 'BEFORE DOSE';
        statusBadge.style.background = 'rgba(244, 63, 94, 0.22)';
        statusBadge.style.color = '#fda4af';
        caption.textContent = med.beforeText;
      }
    }

    function selectDrug(idx, glideCamera = true) {
      activeMedIndex = idx;
      const med = MEDICATIONS[idx];

      // Update Inspector Text & Styling
      const catBadge = $('insp-category');
      catBadge.textContent = med.category;
      catBadge.style.background = `${med.color}24`;
      catBadge.style.color = med.color;
      catBadge.style.border = `1px solid ${med.color}66`;

      const nickBadge = $('insp-nickname');
      nickBadge.textContent = `💡 ${med.nickname}`;
      nickBadge.style.color = med.color;

      $('insp-name').textContent = med.name;
      $('insp-pronounce').textContent = med.pronounce;
      $('insp-class').textContent = med.drugClass;
      $('insp-target').textContent = med.targetSite;

      const eli5Block = $('eli5-block');
      eli5Block.style.borderLeftColor = med.color;
      $('eli5-heading').style.color = med.color;
      $('insp-eli5').textContent = med.eli5;
      $('insp-clinical').innerHTML = `<strong>Clinical Mechanism:</strong> ${med.clinical}`;
      $('tour-counter').textContent = `Drug ${idx + 1} of ${MEDICATIONS.length}`;
      const f = FACTS[med.id];
      $('qf-use').textContent = f.use;
      $('qf-watch').textContent = f.watch;
      
      TL.t = 0; TL.last = performance.now();
      document.querySelectorAll('[data-preset]').forEach((b) => b.classList.remove('active'));

      // Update 3D Target Ring & Rebuild Custom MoA Simulation
      targetRing.position.set(...med.pinPos);
      targetRing.material.color.setHex(med.hex);
      buildSimulationForDrug(med);
      updateSimulatorUI();

      // Highlight Active Pin & Sidebar Card
      pinNodes.forEach((p, i) => {
        const isSel = i === idx;
        p.core.scale.setScalar(isSel ? 1.45 : 1.0);
        p.labelWrap.classList.toggle('active', isSel);
      });

      document.querySelectorAll('.med-card-btn').forEach((btn) => {
        const on = Number(btn.dataset.idx) === idx;
        btn.classList.toggle('active', on);
        if (on) btn.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      });

      if (glideCamera) {
        camAnim.active = true;
        camAnim.pos.set(...med.camPos);
        camAnim.target.set(...med.camTarget);
      }
    }

    // =========================================================================
    // 8. SIDEBAR RENDERING, SEARCH, FILTERS & DRAWER CONTROLS
    // =========================================================================
    const medListEl = $('med-list');

    function renderMedicationList() {
      medListEl.innerHTML = '';
      const q = searchQuery.toLowerCase().trim();

      MEDICATIONS.forEach((med, idx) => {
        const catMatch = activeCategory === 'all' || med.category === activeCategory;
        const textMatch =
          !q ||
          med.name.toLowerCase().includes(q) ||
          med.drugClass.toLowerCase().includes(q) ||
          med.nickname.toLowerCase().includes(q) ||
          med.organShort.toLowerCase().includes(q);

        const visible = catMatch && textMatch;
        pinNodes[idx].core.visible = visible;
        pinNodes[idx].hitSphere.visible = visible;
        pinNodes[idx].cssObj.visible = visible && showPins;

        if (!visible) return;

        const btn = document.createElement('button');
        btn.className = `med-card-btn ${idx === activeMedIndex ? 'active' : ''}`;
        btn.dataset.idx = idx;
        btn.innerHTML = `
          <span class="med-dot" style="background:${med.color}; box-shadow: 0 0 8px ${med.color};"></span>
          <div class="med-info-col">
            <div class="med-name-row">${med.name}</div>
            <div class="med-nick-row">${med.nickname}</div>
          </div>
          <span class="med-organ-tag">${med.organShort}</span>
        `;
        btn.addEventListener('click', () => selectDrug(idx, true));
        medListEl.appendChild(btn);
      });
      if (!medListEl.children.length) medListEl.innerHTML = '<div class="no-results">No matching medications</div>';
    }

    $('med-search').addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderMedicationList();
    });

    $('category-pills').addEventListener('click', (e) => {
      const btn = e.target.closest('.cat-btn');
      if (!btn) return;
      document.querySelectorAll('.cat-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeCategory = btn.dataset.cat;
      renderMedicationList();
    });

    // Before / After Simulator Toggle Buttons
    $('btn-moa-before').addEventListener('click', () => {
      isAfterDose = false;
      updateSimulatorUI();
    });

    $('btn-moa-after').addEventListener('click', () => {
      isAfterDose = true;
      updateSimulatorUI();
    });

    // Prev / Next Guided Tour
    $('btn-prev').addEventListener('click', () => {
      const nextIdx = (activeMedIndex - 1 + MEDICATIONS.length) % MEDICATIONS.length;
      selectDrug(nextIdx, true);
    });

    $('btn-next').addEventListener('click', () => {
      const nextIdx = (activeMedIndex + 1) % MEDICATIONS.length;
      selectDrug(nextIdx, true);
    });

    // Mobile Bottom Sheet Collapse Toggle
    const inspectorSheet = $('inspector-sheet');
    const explorerSidebar = $('explorer-sidebar');
    $('sheet-toggle').addEventListener('click', () => {
      const collapsed = inspectorSheet.classList.toggle('collapsed');
      explorerSidebar.classList.toggle('drawer-collapsed', collapsed);
    });

    // Top Camera Presets & Toggles
    $('camera-toolbar').addEventListener('click', (e) => {
      const btn = e.target.closest('.hud-btn');
      if (!btn) return;

      const presetKey = btn.dataset.preset;
      if (presetKey && CAM_PRESETS[presetKey]) {
        document.querySelectorAll('[data-preset]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        camAnim.active = true;
        camAnim.pos.copy(CAM_PRESETS[presetKey].pos);
        camAnim.target.copy(CAM_PRESETS[presetKey].target);
      } else if (btn.id === 'btn-orbit') {
        controls.autoRotate = !controls.autoRotate;
        btn.classList.toggle('active', controls.autoRotate);
      } else if (btn.id === 'btn-pins') {
        showPins = !showPins;
        btn.classList.toggle('active', showPins);
        pinNodes.forEach((p) => {
          p.cssObj.visible = showPins && p.core.visible;
        });
      }
    });

    // =========================================================================
    // 9. RAYCASTING FOR DIRECT 3D PIN SELECTION
    // =========================================================================
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downCoords = { x: 0, y: 0 };

    renderer.domElement.addEventListener('pointerdown', (e) => {
      downCoords = { x: e.clientX, y: e.clientY };
    });

    renderer.domElement.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - downCoords.x, e.clientY - downCoords.y) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const visibleHits = clickableTargets.filter((obj) => obj.visible);
      const hits = raycaster.intersectObjects(visibleHits, false);
      if (hits.length > 0) {
        selectDrug(hits[0].object.userData.medIndex, true);
      }
    });

    // =========================================================================
    // 10. ANIMATION LOOP & REAL-TIME MECHANISM-OF-ACTION PHYSICS
    // =========================================================================
    const clock = new THREE.Clock();
    const tempVec = new THREE.Vector3();
    const tmpScale = new THREE.Vector3();

    function animate(now) {
      if (!BG.running) { BG.raf = 0; return; }
      BG.raf = requestAnimationFrame(animate);
      if (document.hidden) return;
      now = now || performance.now();
      const gap = now - BG.last;
      if (gap < 30) return;                          // cap at about 30 fps
      BG.last = now;
      if (BG.paused) { if (now > BG.settleUntil) { BG.running = false; return; } } else bgWatch(now, gap);
      const t = clock.getElapsedTime();
      holoShaderUniforms.uTime.value = t;
      dust.rotation.y = t * 0.02;
      tlTick();
      applyIsolation();

      // Smooth Camera Flight
      if (camAnim.active) {
        camera.position.lerp(camAnim.pos, 0.065);
        controls.target.lerp(camAnim.target, 0.065);
        if (
          camera.position.distanceTo(camAnim.pos) < 0.025 &&
          controls.target.distanceTo(camAnim.target) < 0.025
        ) {
          camAnim.active = false;
        }
      }

      // Rhythmic Systole / Diastole Heartbeat
      const activeMed = MEDICATIONS[activeMedIndex];
      const heartRate = (activeMed.simType === 'amlodipine' || activeMed.simType === 'perindopril') && !isAfterDose ? 8.5 : 5.4;
      const beat = 1.0 + Math.pow(Math.max(0, Math.sin(t * heartRate)), 3) * 0.12;
      if (anatomy.heart) {
        anatomy.heart.scale.setScalar(beat);
      }

      // Circulating Blood Corpuscles along Aorta
      if (anatomy.bloodParticles && anatomy.aortaCurve) {
        const flowSpeed = (activeMed.simType === 'amlodipine' && !isAfterDose) ? 0.0085 : 0.0042;
        const posArr = anatomy.bloodParticles.geometry.attributes.position.array;
        for (let i = 0; i < anatomy.bloodOffsets.length; i++) {
          anatomy.bloodOffsets[i] = (anatomy.bloodOffsets[i] + flowSpeed) % 1.0;
          const pt = anatomy.aortaCurve.getPointAt(anatomy.bloodOffsets[i]);
          const jitter = Math.sin(t * 4 + i) * 0.006;
          posArr[i * 3] = pt.x + jitter;
          posArr[i * 3 + 1] = pt.y;
          posArr[i * 3 + 2] = pt.z + jitter;
        }
        anatomy.bloodParticles.geometry.attributes.position.needsUpdate = true;
      }

      // Active Pin Expanding Wave Ring
      const waveProg = (t * 1.35) % 1.0;
      targetRing.lookAt(camera.position);
      targetRing.scale.setScalar(1.0 + waveProg * 2.5);
      targetRing.material.opacity = (1.0 - waveProg) * 0.85;

      // Update Active Mechanism-of-Action 3D Simulation
      if (simObjects.type === 'valacyclovir') {
        simObjects.viruses.forEach((v, idx) => {
          if (isAfterDose) {
            v.mesh.scale.setScalar(0.35);
            v.mesh.material.color.setHex(0x64748b);
            simObjects.shields[idx].visible = true;
            simObjects.shields[idx].rotation.z = t * 1.2 + idx;
          } else {
            const replicate = 1.0 + Math.sin(t * 6 + v.phase) * 0.35;
            v.mesh.scale.setScalar(replicate);
            v.mesh.material.color.setHex(0xf43f5e);
            simObjects.shields[idx].visible = false;
          }
        });
      } else if (simObjects.type === 'gabapentin') {
        simObjects.pulses.forEach((p) => {
          const speed = isAfterDose ? 0.003 : 0.014;
          p.t = (p.t + speed) % 1.0;
          const nerve = anatomy.peripheralNerves[p.nerveIdx];
          if (nerve) {
            const pt = nerve.curve.getPointAt(p.t);
            p.mesh.position.copy(pt);
          }
          p.mesh.material.color.setHex(isAfterDose ? 0x2dd4bf : 0xf97316);
          p.mesh.scale.setScalar(isAfterDose ? 0.75 : 1.35 + Math.sin(t * 22) * 0.3);
        });
      } else if (simObjects.type === 'levetiracetam') {
        simObjects.nodes.forEach((n) => {
          if (isAfterDose) {
            const calm = 0.8 + Math.sin(t * 2.5) * 0.15;
            n.mesh.scale.setScalar(calm);
            n.mesh.material.color.setHex(0x818cf8);
          } else {
            const storm = Math.sin(t * 26 + n.phase) > 0.3 ? 1.85 : 0.4;
            n.mesh.scale.setScalar(storm);
            n.mesh.material.color.setHex(0xf43f5e);
          }
        });
        simObjects.waveRing.scale.setScalar(isAfterDose ? 1.0 + Math.sin(t * 2.5) * 0.06 : 1.0 + Math.sin(t * 24) * 0.18);
      } else if (simObjects.type === 'eltrombopag') {
        simObjects.platelets.forEach((pl, idx) => {
          const activeCount = isAfterDose ? 28 : 6;
          pl.mesh.visible = idx < activeCount;
          pl.t = (pl.t + (isAfterDose ? 0.006 : 0.0025)) % 1.0;
          const y = -0.35 + pl.t * 0.85;
          const r = pl.radius * (0.4 + pl.t * 0.9);
          pl.mesh.position.set(
            -0.18 + Math.cos(pl.angle + t * 2) * r,
            y,
            Math.sin(pl.angle + t * 2) * r
          );
          pl.mesh.rotation.x = t * 3 + idx;
        });
      } else if (simObjects.type === 'rosuvastatin') {
        simObjects.plaques.forEach((pl) => {
          const targetScale = isAfterDose ? 0.001 : 1.0 + Math.sin(t * 3) * 0.1;
          pl.mesh.scale.lerp(tmpScale.setScalar(targetScale), 0.08);
        });
      } else if (simObjects.type === 'amlodipine') {
        simObjects.dilatorRings.forEach((ring, idx) => {
          const targetR = isAfterDose ? 1.48 : 0.72;
          const pulse = isAfterDose ? Math.sin(t * 4 - idx) * 0.05 : Math.sin(t * 10 - idx) * 0.08;
          const s = targetR + pulse;
          ring.scale.set(s, s, 1);
          ring.material.color.setHex(isAfterDose ? 0x2dd4bf : 0xf43f5e);
        });
      } else if (simObjects.type === 'perindopril') {
        simObjects.spikes.forEach((sp) => {
          if (isAfterDose) {
            sp.mesh.scale.lerp(tmpScale.setScalar(0.01), 0.1);
          } else {
            sp.mesh.scale.lerp(tmpScale.setScalar(1.15), 0.1);
            sp.mesh.position.x = sp.baseX - sp.side * Math.abs(Math.sin(t * 7)) * 0.015;
          }
        });
      } else if (simObjects.type === 'ssri') {
        simObjects.messengers.forEach((m, idx) => {
          const visibleCount = isAfterDose ? 26 : 7;
          m.mesh.visible = idx < visibleCount;
          m.mesh.position.y = m.basePos.y + Math.sin(t * 3 + m.phase) * 0.015;
          m.mesh.scale.setScalar(isAfterDose ? 1.15 : 0.65);
        });
      } else if (simObjects.type === 'guanfacine') {
        simObjects.sparks.forEach((sp, idx) => {
          const dest = isAfterDose ? sp.focusPos : sp.noisePos;
          sp.mesh.position.lerp(dest, 0.08);
          if (!isAfterDose) {
            sp.mesh.position.x += Math.sin(t * 20 + idx) * 0.008;
            sp.mesh.position.y += Math.cos(t * 18 + idx) * 0.008;
          }
        });
        simObjects.focusBeam.visible = isAfterDose;
        simObjects.focusBeam.material.opacity = 0.38 + Math.sin(t * 5) * 0.12;
      }

      // Smart CSS2D Label Occlusion (Fade labels behind body center so view stays clean)
      const camPos = camera.position;
      pinNodes.forEach((p, idx) => {
        if (!p.cssObj.visible) return;
        const distToPin = camPos.distanceTo(p.core.position);
        tempVec.set(0, p.core.position.y, 0);
        const distToCenter = camPos.distanceTo(tempVec);
        const isBehind = idx !== activeMedIndex && distToPin > distToCenter + 0.12;
        p.labelWrap.classList.toggle('occluded', isBehind);
      });

      controls.update();
      composer.render();
      labelRenderer.render(scene, camera);
    }

    // Responsive Resize Handler
    window.addEventListener('resize', () => {
      const W = window.innerWidth, H = window.innerHeight;
      camera.aspect = W / H; camera.updateProjectionMatrix();
      renderer.setSize(W, H); composer.setSize(W, H); labelRenderer.setSize(W, H); bgKick();
    });

    // Auto timeline: 5s without drug -> 5s with drug, looping (scrub / pause supported)
    const TL = { t: 0, playing: true, len: 16, half: 8, last: performance.now() };
    const tlHead = $('tl-head'), tlRange = $('tl-range'), tlTime = $('tl-time'), tlPlay = $('tl-play');
    function tlTick() {
      const n = performance.now(), dt = Math.min((n - TL.last) / 1000, 0.1); TL.last = n;
      if (TL.playing) TL.t = (TL.t + dt) % TL.len;
      const after = TL.t >= TL.half;
      if (after !== isAfterDose) { isAfterDose = after; updateSimulatorUI(); }
      capLoop(TL.t / TL.len);
      if (TL.playing) tlRange.value = TL.t;
      tlTime.textContent = TL.t.toFixed(1) + 's / ' + TL.len + 's · ' + (after ? 'WITH DRUG' : 'NO DRUG');
    }
    tlPlay.addEventListener('click', () => { TL.playing = !TL.playing; TL.last = performance.now(); tlPlay.textContent = TL.playing ? '⏸ Pause' : '▶ Play'; });
    tlRange.addEventListener('input', () => { TL.playing = false; tlPlay.textContent = '▶ Play'; TL.t = Number(tlRange.value); });

    // Background framing: drop the model into the free area below the cards
    function applyViewOffset() { const W = window.innerWidth, H = window.innerHeight; camera.setViewOffset(W, H, 0, -H * 0.12, W, H); }
    applyViewOffset();
    window.addEventListener('resize', applyViewOffset);

    const SHOW = {
      levetiracetam: ['brain'], sertraline: ['brain'], citalopram: ['brain'], guanfacine: ['brain'],
      eltrombopag: ['pelvis', 'skel'], rosuvastatin: ['liver', 'cardio'],
      amlodipine: ['heart', 'cardio'], perindopril: ['heart', 'cardio'],
      gabapentin: ['cord', 'nerves'], valacyclovir: ['cord', 'nerves']
    };
    function setIso(on) {
      ISO.on = on;
      const b = $('btn-iso'); if (b) b.classList.toggle('active', on);
      if (!on) renderMedicationList();
    }
    function applyIsolation() {
      if (!PARTS) return;
      const keep = new Set(ISO.on ? (SHOW[MEDICATIONS[activeMedIndex].simType] || []) : Object.keys(PARTS));
      Object.entries(PARTS).forEach(([k, objs]) => objs.forEach((o) => { o.visible = keep.has(k); }));
      BODY.visible = false;   // no body: only the selected product's organs are shown
      Object.keys(LAYERS).forEach((k) => {
        const on = !ISO.on && LAYSTATE[k];
        LAYERS[k].visible = on;
        if (LAYBTN[k]) LAYBTN[k].classList.toggle('active', on);
      });
      if (REALISTIC_ANATOMY) {
        const targetByDrug = {
          levetiracetam: ['organs', 'brain'], sertraline: ['organs', 'brain'],
          citalopram: ['organs', 'brain'], guanfacine: ['organs', 'brain'],
          eltrombopag: ['skeleton', 'pelvis'], rosuvastatin: ['organs', 'liver'],
          amlodipine: ['organs', 'heart'], perindopril: ['organs', 'heart'],
          gabapentin: ['nerves', 'spinal_cord'], pregabalin: ['nerves', 'spinal_cord'],
          valacyclovir: ['nerves', 'spinal_cord']
        };
        Object.values(REALISTIC_SYSTEMS).forEach((group) => { group.visible = false; });
        if (!ISO.on) {
          Object.values(REALISTIC_SYSTEMS).forEach((group) => { group.visible = true; });
        } else {
          const [systemName, partName] = targetByDrug[MEDICATIONS[activeMedIndex].simType] || [];
          const system = REALISTIC_SYSTEMS[systemName];
          const target = REALISTIC_ANATOMY.getObjectByName(partName);
          if (system && target) {
            system.visible = true;
            system.traverse((node) => { node.visible = node === system; });
            let node = target;
            while (node && node !== system) { node.visible = true; node = node.parent; }
            target.traverse((node) => { node.visible = true; });
          } else if (system) system.visible = true;
        }
      }
      if (ISO.on) pinNodes.forEach((p, i) => { const v = i === activeMedIndex; p.core.visible = false; p.hitSphere.visible = false; p.cssObj.visible = false; targetRing.visible = false; });
    }

    // Guided auto-tour: one full 10s timeline per drug
    let tourOn = false, tourTimer = null, flipTimer = null;
    function stopTour() {
      tourOn = false; clearInterval(tourTimer); clearTimeout(flipTimer);
      const b = $('btn-tour');
      b.classList.remove('active'); b.innerHTML = '<span>▶ Tour</span>';
    }
    function tourStep() {
      selectDrug((activeMedIndex + 1) % MEDICATIONS.length, true);
    }
    $('btn-tour').addEventListener('click', (e) => {
      if (tourOn) return stopTour();
      tourOn = true;
      const b = e.currentTarget; b.classList.add('active'); b.innerHTML = '<span>⏸ Stop</span>';
      tourStep(); tourTimer = setInterval(tourStep, 10500);
    });
    controls.addEventListener('start', stopTour);
    explorerSidebar.addEventListener('pointerdown', stopTour);

    // Quiz mode (questions built from the dataset)
    const quizEl = $('quiz');
    let qScore = 0, qTotal = 0, qAns = 0, qPick = -1, qDone = false, qText = '', qOpts = [];
    const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
    function renderQuiz() {
      quizEl.innerHTML = `<h3><span>🎓 Quiz</span><span>${qScore}/${qTotal}</span></h3><div class="q">${qText}</div>` +
        qOpts.map((i) => `<button class="opt ${qDone ? (i === qAns ? 'right' : i === qPick ? 'wrong' : '') : ''}" data-i="${i}" ${qDone ? 'disabled' : ''}>${MEDICATIONS[i].name}</button>`).join('') +
        (qDone ? `<div class="qfb">${qPick === qAns ? '✅ Correct!' : '❌ It was ' + MEDICATIONS[qAns].name + '.'} ${MEDICATIONS[qAns].eli5}</div><button class="tour-btn" data-next>Next question →</button>` : '');
    }
    function newQuestion() {
      qAns = Math.floor(Math.random() * MEDICATIONS.length); qDone = false; qPick = -1;
      const m = MEDICATIONS[qAns], kind = Math.floor(Math.random() * 3);
      qText = [`Which drug is known as “${m.nickname}”?`, `Which drug works like this? ${m.clinical}`, `Which drug targets: ${m.targetSite}?`][kind];
      const others = shuffle(MEDICATIONS.map((_, i) => i).filter((i) => i !== qAns)).slice(0, 3);
      qOpts = shuffle([qAns, ...others]);
      renderQuiz();
    }
    quizEl.addEventListener('click', (e) => {
      const o = e.target.closest('.opt');
      if (o && !qDone) {
        qPick = Number(o.dataset.i); qDone = true; qTotal++;
        if (qPick === qAns) qScore++;
        selectDrug(qAns, true); renderQuiz();
      } else if (e.target.closest('[data-next]')) newQuestion();
    });
    $('btn-quiz').addEventListener('click', (e) => {
      const open = quizEl.classList.toggle('open');
      e.currentTarget.classList.toggle('active', open);
      if (open) { stopTour(); qScore = 0; qTotal = 0; newQuestion(); }
    });

    // Screenshot of the 3D view
    $('btn-shot').addEventListener('click', () => {
      composer.render();
      const a = document.createElement('a');
      a.download = `${MEDICATIONS[activeMedIndex].id}-${isAfterDose ? 'after' : 'before'}.png`;
      a.href = renderer.domElement.toDataURL('image/png');
      a.click();
    });

    // ---- Background API (used by index.html) ----
// ---- Explanation caption (what the model is showing) ----
    const capStyle = document.createElement('style');
    capStyle.textContent = `
      #bgCaption { position: fixed; left: 10px; bottom: 72px; z-index: 8; box-sizing: border-box;
        width: min(440px, calc(100vw - 84px)); max-height: 46vh; overflow-y: auto; padding: 10px 12px; border-radius: 12px;
        background: rgba(8,15,29,.74); -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px);
        border: 1px solid rgba(148,163,184,.25); box-shadow: 0 8px 24px rgba(0,0,0,.35);
        color: #e2e8f0; font: 12.5px/1.45 Inter, system-ui, sans-serif; text-align: left; }
      #bgCaption .bc-head { display: flex; align-items: center; flex-wrap: wrap; }
      #bgCaption .bc-head b { font-size: 14px; color: #fff; }
      #bgCaption .bc-btns { margin-left: auto; display: flex; gap: 6px; }
      #bgCaption .bc-anim, #bgCaption .bc-theme { width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(148,163,184,.35); background: rgba(255,255,255,.08); color: #e2e8f0; font-size: 13px; cursor: pointer; }
      #bgCaption .bc-class { color: #94a3b8; margin-left: 6px; font-size: 11.5px; }
      #bgCaption .bc-target { margin: 6px 0 4px; color: #cbd5e1; font-size: 11.5px; }
      #bgCaption .bc-badge { font-size: 11px; font-weight: 700; letter-spacing: .05em; padding: 2px 8px; border-radius: 999px; }
      #bgCaption .bc-badge.before { background: rgba(244,63,94,.22); color: #fda4af; }
      #bgCaption .bc-badge.after { background: rgba(74,222,128,.2); color: #86efac; }
      #bgCaption .bc-phase { display: flex; align-items: flex-start; gap: 8px; margin-top: 5px; padding: 3px 0 3px 6px; border-left: 3px solid transparent; transition: border-color .3s; }
      #bgCaption .bc-phase p { opacity: .72; transition: opacity .3s; }
      #bgCaption .bc-phase.on p { opacity: 1; }
      #bgCaption .bc-phase:not(.on) .bc-badge { filter: saturate(.55); }
      #bgCaption .bc-phase .bc-badge { flex: none; width: 74px; text-align: center; margin-top: 1px; }
      #bgCaption .bc-phase.p-before.on { border-left-color: #fb7185; }
      #bgCaption .bc-phase.p-after.on { border-left-color: #4ade80; }
      #bgCaption .bc-loop { display: block; width: 120px; height: 52px; margin: 6px auto 2px; overflow: visible; }
      #bgCaption .lobe { fill: none; stroke-width: 3.4; stroke-linecap: round; opacity: .28; transition: opacity .3s; }
      #bgCaption .lobe.before { stroke: #fb7185; }
      #bgCaption .lobe.after { stroke: #4ade80; }
      #bgCaption .lobe.on { opacity: 1; }
      #bgCaption .bc-dot { fill: #fff; filter: drop-shadow(0 0 3px rgba(255,255,255,.9)); }
      html[data-bg="day"] #bgCaption { background: rgba(255,255,255,.84); border-color: rgba(15,23,42,.14); color: #1e293b; box-shadow: 0 8px 24px rgba(15,60,100,.18); }
      html[data-bg="day"] #bgCaption .bc-head b { color: #0f172a; }
      html[data-bg="day"] #bgCaption .bc-class, html[data-bg="day"] #bgCaption .bc-detail h2, html[data-bg="day"] #bgCaption .bc-note { color: #64748b; }
      html[data-bg="day"] #bgCaption .bc-target { color: #334155; }
      html[data-bg="day"] #bgCaption .bc-badge.before { background: rgba(244,63,94,.14); color: #9f1239; }
      html[data-bg="day"] #bgCaption .bc-badge.after { background: rgba(34,197,94,.16); color: #14532d; }
      html[data-bg="day"] #bgCaption .bc-more { color: #0369a1; }
      html[data-bg="day"] #bgCaption .lobe.before { stroke: #e11d48; }
      html[data-bg="day"] #bgCaption .lobe.after { stroke: #16a34a; }
      html[data-bg="day"] #bgCaption .bc-dot { fill: #0f172a; }
      html[data-bg="day"] #bgCaption .bc-anim, html[data-bg="day"] #bgCaption .bc-theme { border-color: rgba(15,23,42,.25); background: rgba(15,23,42,.06); color: #1e293b; }
      #bgCaption p { margin: 0; }
      #bgCaption .bc-more { margin-top: 8px; background: none; border: 0; padding: 4px 0; min-height: 28px; color: #7dd3fc; font: 600 12px Inter, system-ui, sans-serif; cursor: pointer; }
      #bgCaption .bc-detail h2 { margin: 8px 0 2px; font-size: 11px; letter-spacing: .06em; text-transform: uppercase; color: #94a3b8; }
      #bgCaption .bc-note { margin-top: 8px; font-size: 11px; color: #94a3b8; }
      #bgCaption [hidden] { display: none; }
      /* compact by default so the calculator keeps the screen; tap the title to expand */
      #bgCaption { left: 8px; bottom: 50px; width: min(300px, calc(100vw - 70px)); max-height: 34vh; padding: 5px 8px; border-radius: 10px; font-size: 11.5px; line-height: 1.35; }
      #bgCaption .bc-head { cursor: pointer; flex-wrap: nowrap; }
      #bgCaption .bc-head b { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      #bgCaption .bc-chev { margin-left: 6px; font-size: 10px; opacity: .7; flex: none; }
      #bgCaption .bc-btns { flex: none; }
      #bgCaption .bc-anim, #bgCaption .bc-theme { width: 28px; height: 28px; font-size: 13px; }
      #bgCaption.mini .bc-class, #bgCaption.mini .bc-target, #bgCaption.mini .bc-more, #bgCaption.mini .bc-detail,
      #bgCaption.mini .bc-phase:not(.on), #bgCaption.mini .bc-note { display: none; }
      #bgCaption .bc-loop { width: 84px; height: 36px; margin: 2px auto 0; }
      #bgCaption.mini .bc-loop { float: left; margin: 2px 8px 0 0; width: 64px; height: 28px; }
      #bgCaption.mini .bc-phase { margin-top: 2px; padding: 0; border-left: 0; }
      #bgCaption.mini .bc-phase .bc-badge { width: auto; padding: 1px 6px; font-size: 9.5px; }
      #bgCaption.mini .bc-phase p { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 11px; }
      #bgCaption .bc-phase { margin-top: 3px; }
      @media print { #bgCaption { display: none !important; } }
      #bgCaption { display: none !important; }
      /* Minimal beating popup: drug name + with / without drug effect. Background transparency is admin-controlled. */
      #bgPop { --pa: .2; position: fixed; left: 4px; top: 42%; z-index: 8; width: 150px; max-height: 46vh; overflow-y: auto; box-sizing: border-box; padding: 4px 6px; border-radius: 8px;
        pointer-events: auto; cursor: pointer; -webkit-tap-highlight-color: transparent; text-align: center; font: 600 9px/1.2 Inter, system-ui, sans-serif; color: #e2e8f0;
        background: rgba(8,15,29,var(--pa)); border: 1px solid rgba(148,163,184,calc(var(--pa) * 1.2));
        text-shadow: 0 1px 3px rgba(0,0,0,.9); }
      #bgPop[hidden] { display: none; }
      #bgPop .bp-name { font-weight: 800; font-size: 10px; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      #bgPop .bp-loop { display: block; width: 44px; height: 19px; margin: 1px auto; overflow: visible; }
      #bgPop .lobe { fill: none; stroke-width: 3.6; stroke-linecap: round; opacity: .3; transition: opacity .3s; }
      #bgPop .lobe.before { stroke: #fb7185; } #bgPop .lobe.after { stroke: #4ade80; } #bgPop .lobe.on { opacity: 1; }
      #bgPop .bp-dot { fill: #fff; }
      #bgPop .bp-eff { display: block; overflow: visible; white-space: normal; overflow-wrap: anywhere; font-weight: 500; font-size: 9px; line-height: 1.3; color: #cbd5e1; }
      #bgPop .bp-go { display: block; margin-top: 3px; font-weight: 800; font-size: 8.5px; color: #7dd3fc; }
      html[data-bg="day"] #bgPop .bp-go { color: #0369a1; }
      #bgPop .bp-tag { display: none; }
      #bgPop.is-before .bp-tag { color: #fda4af; } #bgPop.is-after .bp-tag { color: #86efac; }
      html[data-bg="day"] #bgPop { color: #1e293b; background: rgba(255,255,255,var(--pa)); border-color: rgba(15,23,42,calc(var(--pa) * .8)); text-shadow: 0 1px 2px rgba(255,255,255,.9); }
      html[data-bg="day"] #bgPop .bp-name { color: #0f172a; } html[data-bg="day"] #bgPop .bp-eff { color: #334155; } html[data-bg="day"] #bgPop .bp-dot { fill: #0f172a; }
      html[data-bg="day"] #bgPop.is-before .bp-tag { color: #9f1239; } html[data-bg="day"] #bgPop.is-after .bp-tag { color: #14532d; }
      @media (max-width: 700px) { #bgPop { width: 136px; max-height: 38vh; top: auto; bottom: 64px; } }
      @media print { #bgPop { display: none !important; } }
    `;
    document.head.appendChild(capStyle);
    // Infinity loop (lemniscate) split into two S-shaped halves: first half = NO DRUG (red), second half = WITH DRUG (green)
    const loopPt = (t) => { const s = Math.sin(t), d = 1 + s * s; return [60 + 52 * Math.cos(t) / d, 26 + 52 * s * Math.cos(t) / d]; };
    const loopPath = (t0, t1) => { let d = ''; for (let i = 0; i <= 48; i++) { const p = loopPt(t0 + (t1 - t0) * i / 48); d += (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); } return d; };
    const cap = document.createElement('div');
    cap.id = 'bgCaption'; cap.hidden = true;
    let capMini = true; try { capMini = localStorage.getItem('nir8.bg.capmini') !== '0'; } catch (e) {}
    cap.classList.toggle('mini', capMini);
    cap.setAttribute('role', 'complementary'); cap.setAttribute('aria-label', 'About the 3D model');
    cap.innerHTML = '<div class="bc-head"><b class="bc-name"></b><span class="bc-chev" aria-hidden="true">▾</span><span class="bc-class"></span><span class="bc-btns"><button type="button" class="bc-theme" aria-label="Switch to day mode"></button><button type="button" class="bc-anim" aria-label="Pause animation"></button></span></div>' +
      '<div class="bc-target"></div>' +
      '<svg class="bc-loop" viewBox="0 0 120 52" aria-hidden="true"><path class="lobe before" d="' + loopPath(0, Math.PI) + '"/><path class="lobe after" d="' + loopPath(Math.PI, 2 * Math.PI) + '"/><circle class="bc-dot" r="4.2" cx="60" cy="26"/></svg>' +
      '<div class="bc-phase p-before"><span class="bc-badge before">NO DRUG</span><p class="bc-before"></p></div>' +
      '<div class="bc-phase p-after"><span class="bc-badge after">WITH DRUG</span><p class="bc-after"></p></div>' +
      '<button type="button" class="bc-more" aria-expanded="false">More about this model ▾</button>' +
      '<div class="bc-detail" hidden><h2>In simple words</h2><p class="bc-eli5"></p><h2>How it works</h2><p class="bc-clin"></p>' +
      '<h2>Used for</h2><p class="bc-use"></p><h2>Watch for</h2><p class="bc-watch"></p>' +
      '<p class="bc-note">Educational visualization only: simplified, not medical advice. Follow your prescriber and the product label.</p></div>';
    document.body.appendChild(cap);
    const POP = Object.assign({ on: true, transparency: 80 }, window.__bgPopCfg || {});
    const pop = document.createElement('div');
    pop.id = 'bgPop'; pop.hidden = true; pop.setAttribute('role', 'link'); pop.tabIndex = 0; pop.title = 'Open in the 3D Anatomy Explorer';
    pop.innerHTML = '<div class="bp-name"></div><svg class="bp-loop" viewBox="0 0 120 52"><path class="lobe before" d="' + loopPath(0, Math.PI) + '"/><path class="lobe after" d="' + loopPath(Math.PI, 2 * Math.PI) + '"/><circle class="bp-dot" r="4.6" cx="60" cy="26"/></svg><div class="bp-tag"></div><div class="bp-eff"></div><span class="bp-go">Open 3D view ›</span>';
    document.body.appendChild(pop);
    const popQ = (sel) => pop.querySelector(sel);
    const popGo = () => { const id = pop.dataset.medId; if (id) window.open('anatomy#' + encodeURIComponent(id), '_blank', 'noopener'); };
    pop.addEventListener('click', popGo);
    pop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); popGo(); } });
    function popStyle() { pop.style.setProperty('--pa', String(Math.max(0, Math.min(1, 1 - Number(POP.transparency) / 100)))); }
    popStyle();
    const capQ = (sel) => cap.querySelector(sel);
    const capSet = (sel, v) => { const el = capQ(sel); if (el.textContent !== v) el.textContent = v; };
    const capDot = capQ('.bc-dot'), capMore = capQ('.bc-more'), capDetail = capQ('.bc-detail');
    const capAnim = capQ('.bc-anim'), capTheme = capQ('.bc-theme');
    function bgSyncTheme() {
      const day = document.documentElement.dataset.bg === 'day';
      capTheme.textContent = day ? '🌙' : '☀️';
      capTheme.setAttribute('aria-label', day ? 'Switch to night mode' : 'Switch to day mode');
      capTheme.title = capTheme.getAttribute('aria-label');
    }
    const capChev = capQ('.bc-chev');
    function capSyncMini() { capChev.textContent = cap.classList.contains('mini') ? '▾' : '▴'; }
    capQ('.bc-head').addEventListener('click', (e) => {
      if (e.target.closest('.bc-btns')) return;
      cap.classList.toggle('mini');
      try { localStorage.setItem('nir8.bg.capmini', cap.classList.contains('mini') ? '1' : '0'); } catch (err) {}
      capSyncMini();
    });
    capSyncMini();
    capTheme.addEventListener('click', () => window.NIR8Anatomy.setTheme(document.documentElement.dataset.bg === 'day' ? 'night' : 'day'));
    bgSyncTheme();
    function bgSyncBtn() {
      capAnim.textContent = BG.paused ? '▶' : '⏸';
      capAnim.setAttribute('aria-label', BG.paused ? 'Play animation' : 'Pause animation');
      capAnim.title = BG.auto ? 'Paused automatically to save performance. Tap to play.' : (BG.paused ? 'Play animation' : 'Pause animation');
    }
    capAnim.addEventListener('click', () => window.NIR8Anatomy.setAnimated(BG.paused));
    bgSyncBtn();
    capMore.addEventListener('click', () => {
      const open = capDetail.hidden;
      capDetail.hidden = !open;
      capMore.setAttribute('aria-expanded', String(open));
      capMore.textContent = open ? 'Show less ▴' : 'More about this model ▾';
    });
    function capLoop(u) { const p = loopPt(u * 2 * Math.PI); capDot.setAttribute('cx', p[0].toFixed(2)); capDot.setAttribute('cy', p[1].toFixed(2)); const d = popQ('.bp-dot'); d.setAttribute('cx', p[0].toFixed(2)); d.setAttribute('cy', p[1].toFixed(2)); }
    function updateCaption(med) {
      const f = FACTS[med.id] || { use: '', watch: '' };
      capSet('.bc-name', med.name); capSet('.bc-class', med.drugClass); pop.dataset.medId = med.id; pop.setAttribute('aria-label', med.name + ': ' + med.eli5 + ' Open in 3D Anatomy Explorer');
      { const n = popQ('.bp-name'); if (n.textContent !== med.name) n.textContent = med.name;
        pop.classList.toggle('is-before', !isAfterDose); pop.classList.toggle('is-after', isAfterDose);
        const tg = isAfterDose ? 'WITH DRUG' : 'NO DRUG', ef = med.eli5;
        if (popQ('.bp-tag').textContent !== tg) popQ('.bp-tag').textContent = tg; if (popQ('.bp-eff').textContent !== ef) popQ('.bp-eff').textContent = ef;
        popQ('.lobe.before').classList.toggle('on', !isAfterDose); popQ('.lobe.after').classList.toggle('on', isAfterDose); }
      capSet('.bc-target', 'Target: ' + med.targetSite);
      capQ('.p-before').classList.toggle('on', !isAfterDose);
      capQ('.p-after').classList.toggle('on', isAfterDose);
      capQ('.lobe.before').classList.toggle('on', !isAfterDose);
      capQ('.lobe.after').classList.toggle('on', isAfterDose);
      capSet('.bc-before', med.beforeText.replace(/^Untreated:\s*/, ''));
      capSet('.bc-after', med.afterText.replace(/^Active Dose:\s*/, ''));
      capSet('.bc-eli5', med.eli5); capSet('.bc-clin', med.clinical);
      capSet('.bc-use', f.use); capSet('.bc-watch', f.watch);
    }

    
const IDS = MEDICATIONS.map((m) => m.id);
    renderer.domElement.style.pointerEvents = 'none';
    ISO.on = true;
    window.NIR8Anatomy = {
      has: (id) => IDS.includes(id),
      show(id) {
        const i = IDS.indexOf(id);
        if (i < 0) { this.hide(); return false; }
        TL.t = 0; TL.last = performance.now();
        selectDrug(i, true);   // glide to the organ
        if (BG.paused) TL.t = TL.half + 0.5;            // still frame shows the calm WITH DRUG state
        const t0 = performance.now(); BG.warm = t0 + 2500; BG.settleUntil = t0 + 2500; BG.gaps.length = 0; bgSyncBtn();
        webglContainer.classList.add('on'); cap.hidden = true; pop.hidden = !POP.on;
        if (!BG.running) { BG.running = true; clock.getDelta(); if (!BG.raf) animate(); }
        return true;
      },
      setAnimated(on) {
        BG.paused = !on; BG.auto = false;
        try { localStorage.setItem('nir8.bg.anim', on ? '1' : '0'); } catch (e) {}
        const t0 = performance.now();
        if (on) { BG.warm = t0 + 2500; BG.gaps.length = 0; if (webglContainer.classList.contains('on')) { BG.running = true; if (!BG.raf) animate(); } }
        else BG.settleUntil = t0 + 300;
        bgSyncBtn();
      },
      isAnimated: () => !BG.paused,
      setPopup(o) {
        if (o && typeof o === 'object') { if ('on' in o) POP.on = o.on !== false; if ('transparency' in o) POP.transparency = Math.max(0, Math.min(95, Number(o.transparency) || 0)); }
        popStyle(); pop.hidden = !(webglContainer.classList.contains('on') && POP.on);
      },
      setTheme(t) {
        document.documentElement.dataset.bg = t === 'day' ? 'day' : 'night';
        try { localStorage.setItem('nir8.bg.theme', t === 'day' ? 'day' : 'night'); } catch (e) {}
        bgSyncTheme();
      },
      hide() {
        webglContainer.classList.remove('on'); cap.hidden = true; pop.hidden = true;
        BG.running = false;
      }
    };
    window.dispatchEvent(new Event('nir8-anatomy-ready'));
