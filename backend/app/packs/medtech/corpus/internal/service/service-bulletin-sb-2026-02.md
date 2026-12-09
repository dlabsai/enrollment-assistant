# Service Bulletin SB-2026-02: False A02 Blockage Alarm with Software 2.0

**Document type:** Internal service bulletin  
**Product:** DM-Vac 300 Negative Pressure Wound Therapy System  
**Revision:** Rev. 01  
**Effective date:** 2026-03-05  
**Language:** English  
**Notice:** Fictional demo content. Demo MedTech GmbH and the DM-Vac 300 do not exist. Internal document of the fictional company, not for customers.

This bulletin is for Demo MedTech Field Service, Technical Support, customer service and distributor service staff. It is internal. Do not forward it to customers and do not quote its number, the affected serial numbers or the technical cause to customers. Use the customer wording at the end of this bulletin.

## Summary

DM-Vac 300 therapy units with software versions 2.0.0 to 2.0.4 can show alarm A02 (Blockage) although the tubing and the canister are not blocked. The false alarm occurs at low ambient temperatures and shortly after a unit has been moved from a cold environment into a warm room. Software version 2.1.0 corrects the behaviour.

## Affected units

- Software versions 2.0.0, 2.0.1, 2.0.2, 2.0.3 and 2.0.4
- Serial numbers DMV3-2400100 to DMV3-2504999
- Units that have already been updated to software 2.1.0 or later are not affected.

The software version is shown under Settings, About.

## Description

The flow sensor compensation in software 2.0 is too sensitive below an ambient temperature of 12 °C. Under this condition the therapy unit can interpret a normal low flow as a blockage and show alarm A02. Therapy continues during the alarm and the target pressure is maintained. The audible signal repeats until the alarm is acknowledged, which is disturbing for patients, in particular at night and in home care.

## Assessment

Quality Assurance has assessed the issue under reference QA-2026-014. At the date of this bulletin no patient harm has been reported in connection with the false alarm. The correction is carried out as a planned software update. It is not a field safety corrective action.

Every customer report of this alarm is still a complaint. Forward each report to vigilance@demo-medtech.example.com as described in the Complaint Intake Procedure QP-07, even if you are sure that the report matches this bulletin. Quality Assurance uses the reports to monitor the issue.

## What to do when a customer reports alarm A02

1. Ask the customer to carry out the steps for alarm A02 in Section 7 of the instructions for use. A real blockage must always be excluded first.
2. Ask for the serial number and the software version of the therapy unit.
3. If the unit is affected and the steps in the instructions for use do not show a blockage, ask whether the unit has been used or stored in a cold place. A unit that has been below +5 °C must reach room temperature for at least 30 minutes before it is switched on (Section 8 of the instructions for use).
4. If the alarm occurs again, replace the unit with a loan unit with software 2.1.0 within 2 business days and return the affected unit to Field Service for the update.
5. Forward the report to vigilance@demo-medtech.example.com on the same day.

Never tell a customer to ignore alarm A02 and never tell a customer that the alarm is "only a software problem".

## Correction

- Software 2.1.0 was released on 2026-02-10.
- The update is installed by Field Service or by an authorised service partner and takes about 20 minutes per unit.
- Update every affected unit at the next 12-month inspection or within 90 days of the date of this bulletin, whichever comes first.
- Units in home care are updated first.
- After the update, the therapy unit can be set from -40 mmHg to -200 mmHg. Hand over the current instructions for use, Rev. 04, with every updated unit.

Record every update in the service system with the serial number, the date and the new software version.

## Customer wording

Use this wording with customers. Do not add technical details.

"We are aware that the blockage alarm can appear under cold ambient conditions although the tubing is not blocked. A software update that corrects this is available free of charge, and we will arrange the update for your therapy unit. Until then, please continue to follow the instructions for use for every alarm."

## Contacts

- Field Service: fieldservice@demo-medtech.example.com
- Technical Support: support@demo-medtech.example.com, +49 30 23125 300
- Vigilance: vigilance@demo-medtech.example.com
