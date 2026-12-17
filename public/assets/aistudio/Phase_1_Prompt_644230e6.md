# PROJECT: Airbus A320 – Interactive Flight Training & Engineering Simulator

## 1. Project Vision and Core Objective

Develop a sophisticated, browser-based, interactive educational flight simulator using **JavaScript, Three.js, WebGL, and modern web technologies**.

The simulator must be based on the Airbus A320 commercial passenger aircraft.

However, this project is NOT intended to be just a conventional flight simulator.

Its primary purpose is to serve as an interactive aerospace engineering learning environment that teaches the user how a commercial aircraft operates, how its systems interact, and how the aircraft transitions from a powered-down state to engine startup, taxi, takeoff, climb, cruise, descent, approach, and landing.

The user should learn by physically interacting with the virtual cockpit, operating switches, observing instruments, and understanding the engineering principles behind every action.

**Core philosophy:**

"Learn how an aircraft works by operating it, not just by reading about it."

The application must combine:

1. A realistic interactive Airbus A320 cockpit.
2. An educational aircraft systems simulator.
3. A simplified but physically meaningful flight dynamics engine.
4. A guided, step-by-step flight training instructor.
5. Real-time engineering visualizations.
6. An interactive aircraft external 3D model.

The experience should resemble a combination of an aircraft systems trainer, an engineering laboratory, and a flight simulator.

---

# 2. Technology Stack

Use the following technologies:

- JavaScript (ES6+).
- Three.js for 3D graphics.
- WebGL for hardware-accelerated rendering.
- HTML5 and CSS3.
- React or another suitable UI framework if needed.
- Web Audio API for engine sounds, warnings, and cockpit audio.
- A modular JavaScript architecture.
- JSON configuration files for aircraft parameters and training scenarios.

Use a physically consistent simulation architecture.

Avoid implementing the entire application in one JavaScript file.

Separate the aircraft physics, systems logic, cockpit interaction, rendering, instruments, and educational content into independent modules.

---

# 3. Main Application Interface

Create a professional aviation training interface.

The main screen should contain four primary working environments:

### A. Cockpit View

A fully interactive 3D Airbus A320 cockpit.

The user can:
- Look around the cockpit.
- Zoom into individual instruments.
- Click cockpit switches and buttons.
- Operate rotary selectors.
- Move levers.
- Interact with the overhead panel.
- Observe real-time instrument responses.

### B. External Aircraft View

A detailed 3D Airbus A320 external model.

Include:
- Fuselage.
- Wings.
- Winglets.
- Horizontal stabilizer.
- Vertical stabilizer.
- Engines.
- Landing gear.
- Flaps.
- Slats.
- Spoilers.
- Ailerons.
- Elevators.
- Rudder.

All major aerodynamic control surfaces should be animated and connected to the flight control model.

The user must be able to switch between external and cockpit views.

### C. Systems Laboratory

An interactive educational environment for studying individual aircraft systems.

The user can select a system and inspect its components, operating principles, connections, and current status.

Examples:
- Electrical system.
- Fuel system.
- Hydraulic system.
- Pneumatic system.
- Engine systems.
- Flight control system.
- Environmental control system.
- Landing gear system.
- Navigation and avionics.

### D. Flight Instructor

An intelligent step-by-step training interface.

The instructor guides the user through each stage of aircraft operation.

It must explain:
- What action is required.
- Where the relevant control is located.
- Why the action is necessary.
- What system is affected.
- What indications should appear.
- What happens if the action is incorrect or omitted.

The instructor should never simply tell the user to press a button without explaining the engineering principle behind it.

---

# 4. Detailed Cockpit Modeling

Build the cockpit around the Airbus A320 flight deck layout.

The cockpit must contain the following major sections.

## 4.1 Overhead Panel

Create an interactive overhead panel containing educational representations of:

### Electrical System
- Battery switches.
- External power.
- APU generator.
- Engine generators.
- Electrical bus indicators.
- AC and DC electrical distribution.

### Fuel System
- Left and right tank indications.
- Center tank indications.
- Fuel pump switches.
- Crossfeed valve.
- Fuel quantity indicators.

### Pneumatic System
- APU bleed.
- Engine bleed.
- Bleed air pressure indications.
- Crossbleed controls.

### Environmental Control System
- PACK 1.
- PACK 2.
- Temperature controls.
- Cabin air conditioning.
- Cabin pressurization indications.

### Anti-Ice System
- Wing anti-ice.
- Engine anti-ice.

### Lighting System
- Navigation lights.
- Beacon.
- Strobe.
- Landing lights.
- Taxi lights.
- Runway turnoff lights.

Each control must be clickable and connected to the corresponding simulated system.

When a switch changes position, the corresponding system state must update.

## 4.2 Main Instrument Panel

Create functional representations of:

- Primary Flight Display (PFD).
- Navigation Display (ND).
- Electronic Centralized Aircraft Monitor (ECAM).
- Engine and Warning Display.
- Flight Control Unit (FCU).
- Standby flight instruments.
- Airspeed indication.
- Attitude indication.
- Altitude indication.
- Vertical speed.
- Heading.
- Flight director indications.

All instruments must display values derived from the simulation state, not decorative or hardcoded animations.

## 4.3 Flight Control Unit (FCU)

Implement interactive controls for:

- Speed selection.
- Heading selection.
- Altitude selection.
- Vertical speed selection.
- Managed and selected flight modes.
- Autopilot engagement.
- Flight director.
- Autothrust.

Provide simplified educational representations of the Airbus flight guidance modes.

The system must distinguish between selected and managed modes.

## 4.4 Center Pedestal

Include:

- Thrust levers.
- Engine master controls.
- Engine mode selector.
- Speed brake lever.
- Flap lever.
- Rudder trim controls.
- Parking brake.
- Radio management controls.
- Flight management and guidance interface.

All controls must be interactive.

---

# 5. Interactive Aircraft Systems Simulation

This is one of the most important parts of the project.

Do not create isolated switches that only change their visual appearance.

Every cockpit control must have an actual relationship with the underlying aircraft systems.

## 5.1 Electrical System Simulation

Implement a simplified electrical network.

Represent:
- Batteries.
- External power.
- APU generator.
- Engine generators.
- Electrical buses.
- Electrical loads.

Display the electrical distribution network as an interactive schematic.

When a power source is activated, show which buses receive electrical power.

If a power source is disconnected, show the resulting system changes.

## 5.2 APU Simulation

Implement an educational APU startup sequence.

Include:
- APU master control.
- APU start command.
- APU operating state.
- APU generator availability.
- APU bleed availability.

Display simplified parameters:
- APU rotational speed.
- Exhaust gas temperature.
- Electrical availability.
- Bleed air availability.

Use a state-based model with realistic sequencing and delays.

## 5.3 Fuel System Simulation

Simulate:
- Fuel tanks.
- Fuel pumps.
- Fuel distribution.
- Crossfeed.
- Fuel consumption.

Show fuel flow to the engines.

Display fuel quantity changes during engine operation.

## 5.4 Engine Simulation

Implement a simplified high-bypass turbofan engine model representative of an A320 engine family.

Provide educational representations of:

- N1.
- N2.
- EGT.
- Fuel flow.
- Engine oil pressure.
- Engine oil temperature.
- Thrust output.

The engine model must respond dynamically to throttle input.

Implement engine states:
- OFF.
- STARTING.
- IDLE.
- RUNNING.
- SHUTDOWN.

Engine startup must be a time-dependent process rather than an instantaneous transition.

Display engine parameters in real time.

## 5.5 Hydraulic System

Represent the three hydraulic systems:
- Green.
- Blue.
- Yellow.

Display their pressure and simulated sources.

Show their relationship to:
- Flight controls.
- Landing gear.
- Braking.
- Other relevant hydraulic consumers.

Provide an interactive hydraulic system diagram.

## 5.6 Flight Control System

Implement a simplified educational Airbus fly-by-wire architecture.

Include:
- Sidestick.
- Rudder pedals.
- Elevator.
- Ailerons.
- Rudder.
- Spoilers.
- Flaps.
- Slats.
- Horizontal stabilizer.

Show how pilot inputs are translated into control surface commands.

Provide visual feedback by animating the external aircraft control surfaces.

Explain the difference between pilot input, flight control computer processing, and actual aerodynamic surface movement.

Clearly distinguish this educational model from the full certified Airbus flight control laws.

---

# 6. Guided Flight Training Curriculum

The simulator must include a structured training program.

The user must progress through the stages in the correct sequence.

Do not allow the user to skip essential educational steps without an explanation.

Every stage should have:

1. Learning objectives.
2. Required actions.
3. Interactive cockpit controls.
4. Real-time system feedback.
5. Engineering explanations.
6. Completion conditions.
7. Knowledge assessment.

## STAGE 1: Cold and Dark Aircraft

Initial aircraft condition:

- Aircraft parked.
- Engines OFF.
- APU OFF.
- External power disconnected.
- Main cockpit systems inactive.

Teach the user:

- Aircraft electrical architecture.
- Battery operation.
- External electrical power.
- Cockpit power-up.
- Initial instrument indications.

The instructor must explain how electrical energy reaches the different aircraft buses.

## STAGE 2: Electrical Power and APU Startup

Guide the user through:

- Battery configuration.
- External power connection when available.
- APU master activation.
- APU start.
- Monitoring APU indications.
- Confirming APU availability.
- APU generator operation.

Explain:
- Why an APU is needed.
- How an APU produces electrical power.
- How it supplies pneumatic power.
- The difference between electrical generation and bleed air supply.

## STAGE 3: Aircraft Preparation

Teach the user to understand and configure:

- Fuel system.
- Fuel pumps.
- Fuel quantity.
- Air conditioning.
- Bleed air.
- External power disconnection.
- Cockpit indications.
- Aircraft warning systems.

Include educational explanations for each action.

## STAGE 4: Engine Starting

Implement an interactive engine startup training scenario.

Teach the user:

- Engine mode selection.
- Engine start initiation.
- Starter operation.
- N2 acceleration.
- Fuel introduction.
- Ignition.
- EGT rise.
- N1 stabilization.
- Idle operation.

Provide a detailed engine startup visualization.

The user should be able to observe a simplified engine animation showing the compressor, combustion chamber, and turbine.

Display real-time engine parameters beside the animation.

The instructor must explain the physical processes occurring inside the turbofan engine.

Important:

Use engine-family-specific technical references when configuring numerical parameters.

Do not present approximate values as universal A320 operating procedures. Startup thresholds, switch positions, and operational sequences must be identified as variant- and procedure-dependent educational examples.

## STAGE 5: Post-Start Configuration

Guide the user through the educational post-start process.

Include:
- APU shutdown.
- Electrical power source transition.
- Pneumatic configuration.
- Flight control checks.
- Flap configuration.
- Speed brake configuration.
- Trim indications.
- Takeoff configuration checks.

Explain the function of each system and its effect on aircraft readiness.

## STAGE 6: Taxi Training

Create a fully interactive airport taxi environment.

Include:
- Airport apron.
- Taxiways.
- Runway.
- Ground markings.
- Taxiway signs.

Teach:
- Parking brake operation.
- Engine thrust and taxi speed.
- Nose wheel steering.
- Rudder pedals.
- Braking.
- Taxiway navigation.

Show the aircraft moving over the ground in the external 3D view.

Include a simplified ground-speed and steering model.

## STAGE 7: Takeoff Configuration

Teach the user the aerodynamic and operational concepts behind takeoff preparation.

Include:
- Takeoff flap selection.
- Slat deployment.
- Takeoff thrust.
- Flight control configuration.
- Speed brake behavior.
- Takeoff performance.

Explain:
- Why flaps increase lift.
- How slats affect stall characteristics.
- How wing configuration affects drag.
- What determines takeoff speed.
- How aircraft weight affects takeoff performance.

Provide an interactive wing cross-section visualization.

Show the change in wing geometry and aerodynamic characteristics when flaps and slats are deployed.

## STAGE 8: Takeoff

Create a complete interactive takeoff learning scenario.

The user must control the aircraft through:

1. Initial runway alignment.
2. Thrust application.
3. Acceleration.
4. Airspeed monitoring.
5. Rotation.
6. Liftoff.
7. Initial climb.

The aircraft must respond to actual simulated aerodynamic forces.

Animate:
- Engine thrust.
- Landing gear.
- Nose-up rotation.
- Pitch changes.
- Wing lift.
- Aircraft acceleration.

Display real-time:
- IAS.
- Ground speed.
- Pitch angle.
- Angle of attack.
- Vertical speed.
- Altitude.
- Engine thrust.

The instructor must explain the physics of each phase.

## STAGE 9: Climb

Teach:
- Climb rate.
- Pitch and speed relationships.
- Thrust management.
- Drag.
- Lift.
- Aircraft weight.
- Vertical speed.
- Energy management.

Include an interactive energy visualization showing the relationship between kinetic energy and potential energy.

## STAGE 10: Cruise

Introduce:
- Level flight.
- Lift and weight equilibrium.
- Thrust and drag equilibrium.
- Mach number.
- Air density.
- Fuel consumption.
- Aircraft mass reduction.

Explain why commercial aircraft cruise at high altitudes.

Allow the user to change altitude, speed, and aircraft weight and observe the consequences.

## STAGE 11: Descent and Approach

Teach:
- Descent planning.
- Vertical speed.
- Speed management.
- Drag configuration.
- Flap deployment.
- Landing gear deployment.
- Approach path.
- Glide slope.

Provide an interactive visualization of the aircraft approach path.

## STAGE 12: Landing

Teach:
- Final approach.
- Flare.
- Touchdown.
- Ground spoilers.
- Reverse thrust.
- Braking.
- Taxi after landing.

Display the aircraft's actual simulated flight state during landing.

Explain the aerodynamic and mechanical principles behind the landing sequence.

---

# 7. Flight Physics and Aerodynamic Engine

The simulator must have an actual flight dynamics engine.

Do not simply animate the aircraft along a predefined flight path.

Implement a simplified six-degree-of-freedom rigid-body flight model.

Calculate:

- Position.
- Velocity.
- Acceleration.
- Pitch.
- Roll.
- Yaw.
- Angular velocity.
- Angular acceleration.

## Aerodynamic Forces

Implement the following equations:

Lift:

L = 0.5 * rho * V² * S * CL

Drag:

D = 0.5 * rho * V² * S * CD

Dynamic pressure:

q = 0.5 * rho * V²

Thrust:

T = Engine Model Output

Weight:

W = m * g

Implement simplified aerodynamic coefficients as functions of:

- Angle of attack.
- Flap configuration.
- Slat configuration.
- Mach number.
- Reynolds number where appropriate.

Include:

- Lift coefficient.
- Drag coefficient.
- Pitching moment coefficient.
- Stall behavior.
- Ground effect approximation.
- Landing gear drag.

Use a simplified aerodynamic model initially, but organize the architecture so that higher-fidelity aerodynamic models can be introduced later.

The simulator must calculate aircraft motion from forces and moments.

The model should respond continuously to pilot control inputs.

---

# 8. Real-Time Engineering Visualization Laboratory

This section is essential.

The user should be able to visualize the engineering concepts behind flight.

Create interactive visualization modules.

## 8.1 Lift Visualization

Show:
- Airflow around the wing.
- Pressure distribution.
- Lift force vectors.
- Angle of attack.
- Airspeed.
- Lift coefficient.

When the user changes aircraft speed or angle of attack, update the visualization.

## 8.2 Drag Visualization

Show:
- Pressure drag.
- Skin friction drag.
- Induced drag.
- Total drag.

Display the effect of flap deployment and landing gear extension.

## 8.3 Airflow Visualization

Use animated particles to visualize airflow around the aircraft.

Include:
- Streamlines.
- Velocity vectors.
- Wingtip vortices.
- Wake.
- Flow separation.
- Stall visualization.

Make airflow density and speed adjustable.

Clearly label illustrative flow visualizations versus computational fluid dynamics results.

## 8.4 Flight Envelope

Create an interactive flight envelope chart.

Display:
- Airspeed.
- Altitude.
- Stall boundary.
- Maximum operating speed.
- Operating altitude limits.

Use illustrative limits unless validated aircraft-specific data is available.

## 8.5 Aircraft Forces and Moments

Display a real-time 3D force diagram.

Show:
- Lift.
- Drag.
- Weight.
- Thrust.
- Pitching moment.
- Rolling moment.
- Yawing moment.

The vectors must update according to the current flight state.

---

# 9. Intelligent Educational Instructor

Build a contextual training instructor.

The instructor must be aware of:

- Current aircraft configuration.
- Current system states.
- Current flight phase.
- Current instrument readings.
- Previous user actions.
- Current training objective.

For every important cockpit interaction, provide three levels of explanation.

### Level 1: Operational Explanation

What should the user do?

### Level 2: Systems Explanation

Which aircraft system is affected?

### Level 3: Engineering Explanation

What physical or engineering principle explains this behavior?

Example:

User action: Activating an engine fuel pump.

Operational explanation:
The pump provides fuel supply to the engine fuel system.

Systems explanation:
Fuel is delivered from the tank through the associated fuel supply system.

Engineering explanation:
The pump establishes the pressure and flow conditions needed to deliver fuel to the engine.

The instructor should also explain mistakes.

For example:

If the user attempts to start an engine without the required conditions, explain which conditions are missing and why they matter.

Avoid generic error messages.

---

# 10. Interactive Training Assessment

Each training stage should include an assessment.

Evaluate:
- Correct control operation.
- Correct sequence.
- Understanding of system relationships.
- Interpretation of instrument readings.
- Understanding of engineering principles.

Include:

- Practical tasks.
- Knowledge questions.
- Scenario-based exercises.
- Performance reports.

At the end of each stage, provide a report containing:

- Completed actions.
- Incorrect actions.
- System knowledge demonstrated.
- Concepts requiring further study.
- Training progress.

---

# 11. Aircraft Configuration and Technical Data

Create a dedicated aircraft configuration module.

Store aircraft parameters in structured JSON files.

Include:

- Aircraft mass.
- Maximum takeoff mass.
- Wing area.
- Wing span.
- Mean aerodynamic chord.
- Engine parameters.
- Fuel capacity.
- Aerodynamic coefficients.
- Landing gear geometry.
- Flight control surface geometry.
- Performance parameters.

Clearly identify which parameters are:

1. Publicly documented aircraft data.
2. Approximate educational values.
3. Assumed model parameters.
4. Values requiring validation.

Do not fabricate precise Airbus engineering data.

Use public technical references and clearly documented assumptions.

Support different A320 engine variants through separate configuration files.

---

# 12. Visual Quality and User Experience

The simulator should have a professional aerospace engineering appearance.

Use:
- Realistic cockpit materials.
- Detailed instrument displays.
- Professional typography.
- Clear system status indicators.
- Smooth animations.
- Interactive 3D controls.
- Responsive layout.

Provide camera presets:

1. Cockpit pilot view.
2. Overhead panel close-up.
3. Main instrument panel.
4. Center pedestal.
5. External front view.
6. External side view.
7. External rear view.
8. External aircraft overview.

Allow the user to move freely around the cockpit and aircraft.

---

# 13. Software Architecture

Use a modular architecture.

Suggested project structure:

```text
A320_Training_Simulator/
│
├── index.html
├── package.json
│
├── src/
│   ├── main.js
│   │
│   ├── core/
│   │   ├── Simulator.js
│   │   ├── SimulationClock.js
│   │   ├── EventManager.js
│   │   └── StateManager.js
│   │
│   ├── aircraft/
│   │   ├── A320.js
│   │   ├── AircraftConfig.js
│   │   ├── AircraftState.js
│   │   ├── FlightDynamics.js
│   │   └── FlightControls.js
│   │
│   ├── systems/
│   │   ├── ElectricalSystem.js
│   │   ├── FuelSystem.js
│   │   ├── APUSystem.js
│   │   ├── EngineSystem.js
│   │   ├── HydraulicSystem.js
│   │   ├── PneumaticSystem.js
│   │   └── EnvironmentalSystem.js
│   │
│   ├── cockpit/
│   │   ├── CockpitScene.js
│   │   ├── OverheadPanel.js
│   │   ├── MainPanel.js
│   │   ├── CenterPedestal.js
│   │   ├── PFD.js
│   │   ├── ND.js
│   │   ├── ECAM.js
│   │   └── FCU.js
│   │
│   ├── physics/
│   │   ├── Aerodynamics.js
│   │   ├── Atmosphere.js
│   │   ├── EnginePhysics.js
│   │   └── RigidBody.js
│   │
│   ├── visualization/
│   │   ├── AirflowVisualization.js
│   │   ├── ForceVectors.js
│   │   ├── WingVisualization.js
│   │   └── AircraftExternalView.js
│   │
│   ├── instructor/
│   │   ├── FlightInstructor.js
│   │   ├── TrainingManager.js
│   │   ├── TrainingScenarios.js
│   │   └── AssessmentEngine.js
│   │
│   ├── ui/
│   │   ├── MainInterface.js
│   │   ├── SystemPanel.js
│   │   ├── TrainingPanel.js
│   │   └── InstrumentPanel.js
│   │
│   └── data/
│       ├── a320_config.json
│       ├── training_scenarios.json
│       └── aerodynamic_data.json
│
└── assets/
    ├── aircraft/
    ├── cockpit/
    ├── textures/
    └── audio/
```

---

# 14. Development Strategy

Do not attempt to implement the entire simulator in one development step.

Develop the project incrementally.

### Phase 1 – Interactive Cockpit Foundation

Build:
- Main interface.
- Three.js scene.
- Basic A320 cockpit.
- Interactive overhead panel.
- Main instrument panel.
- Center pedestal.
- Camera navigation.
- Functional cockpit switches.

At this stage, establish a reliable interaction architecture.

### Phase 2 – Aircraft Systems

Implement:
- Electrical system.
- APU.
- Fuel system.
- Engine startup.
- Pneumatic system.
- Basic hydraulic system.

Ensure all systems communicate with each other.

### Phase 3 – Guided Ground Operations

Implement:
- Cold and dark.
- Power-up.
- APU startup.
- Engine startup.
- Aircraft preparation.
- Taxi.

Build the training instructor alongside these features.

### Phase 4 – Flight Dynamics

Implement:
- Aerodynamic forces.
- Engine thrust.
- Flight controls.
- Rigid-body physics.
- Ground movement.
- Takeoff and climb.

### Phase 5 – Engineering Laboratory

Implement:
- Lift and drag visualizations.
- Airflow.
- Pressure distribution.
- Force vectors.
- Wing configuration.
- Flight envelope.

### Phase 6 – Complete Flight Training

Implement:
- Takeoff.
- Climb.
- Cruise.
- Descent.
- Approach.
- Landing.

### Phase 7 – Refinement

Improve:
- 3D model fidelity.
- Cockpit interaction.
- Instrument accuracy.
- Flight physics.
- Sound effects.
- Educational content.
- Performance optimization.

---

# 15. Critical Development Requirements

These requirements are mandatory.

1. The simulator must be educational, not merely visually impressive.

2. Every important cockpit control must have a meaningful functional relationship with the underlying aircraft systems.

3. Instrument readings must be generated from actual simulation variables.

4. Aircraft movement must be based on simulated forces and moments, not predefined animations.

5. Every training step must explain the operational, systems, and engineering reasons behind the required action.

6. All important system states must be observable.

7. The architecture must support future expansion toward higher-fidelity aircraft systems and aerodynamic models.

8. Keep aircraft data separate from application code.

9. Use realistic time-dependent system transitions.

10. Never silently ignore an incorrect user action. Explain why the action cannot be performed.

11. Clearly distinguish simplified educational models from validated aircraft engineering data.

12. Use publicly available technical documentation where possible. Do not reproduce proprietary Airbus software or claim certification-level fidelity.

13. Treat all procedures as educational simulations, not as real-world operating instructions. Real aircraft operation must always follow the applicable approved aircraft documentation and qualified instruction.

---

# 16. Final Deliverable

The final application should allow a beginner aerospace engineering student to:

- Enter a virtual Airbus A320 cockpit.
- Understand the function of its major instruments.
- Operate the overhead panel.
- Understand electrical power distribution.
- Start the APU in a simulated environment.
- Understand how the engines start.
- Observe engine parameters.
- Understand the relationship between aircraft systems.
- Configure the aircraft for a simulated flight.
- Taxi.
- Perform a simulated takeoff.
- Control the aircraft in flight.
- Understand lift, drag, thrust, and weight.
- Perform a simulated landing.
- Learn the engineering principles behind every stage.

**The ultimate objective is to transform the Airbus A320 into an interactive aerospace engineering classroom where the student learns aircraft systems, aerodynamics, propulsion, flight mechanics, and aircraft operation through practical experimentation.**

Begin with Phase 1 only.

Before writing code, present:

1. The proposed application architecture.
2. The cockpit 3D modeling strategy.
3. The interaction architecture.
4. The data flow between cockpit controls and aircraft systems.
5. The implementation plan for Phase 1.

Then implement Phase 1 as a working application.

Do not generate empty placeholder modules or claim that a feature is functional when it is only visually represented.

Provide complete source code, installation instructions, and a working development server command.