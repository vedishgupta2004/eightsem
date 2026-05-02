#!/usr/bin/env python3
import requests
import sys
import json
import base64
from datetime import datetime, timezone, timedelta
from pathlib import Path

class SmartFoodBridgeAPITester:
    def __init__(self, base_url="https://smart-donate-2.preview.emergentagent.com"):
        self.base_url = base_url
        self.admin_token = None
        self.donor_token = None
        self.ngo_token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []

    def log_test(self, name, success, details=""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ {name}")
        else:
            print(f"❌ {name} - {details}")
        
        self.test_results.append({
            "test": name,
            "success": success,
            "details": details
        })

    def run_test(self, name, method, endpoint, expected_status, data=None, token=None):
        """Run a single API test"""
        url = f"{self.base_url}/api/{endpoint}"
        headers = {'Content-Type': 'application/json'}
        if token:
            headers['Authorization'] = f'Bearer {token}'

        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=10)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=10)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers, timeout=10)

            success = response.status_code == expected_status
            details = f"Status: {response.status_code}"
            if not success:
                details += f" (expected {expected_status})"
                try:
                    error_data = response.json()
                    details += f" - {error_data.get('detail', 'No error details')}"
                except:
                    details += f" - {response.text[:100]}"

            self.log_test(name, success, details)
            return success, response.json() if success and response.content else {}

        except Exception as e:
            self.log_test(name, False, f"Error: {str(e)}")
            return False, {}

    def test_admin_login(self):
        """Test admin login"""
        success, response = self.run_test(
            "Admin Login",
            "POST",
            "auth/login",
            200,
            data={"email": "admin@smartfoodbridge.com", "password": "admin123"}
        )
        if success and 'token' in response:
            self.admin_token = response['token']
            return True
        return False

    def test_ngo_login(self):
        """Test NGO login"""
        success, response = self.run_test(
            "NGO Login (Feeding Indore)",
            "POST",
            "auth/login",
            200,
            data={"email": "feeding@indore.org", "password": "ngo12345"}
        )
        if success and 'token' in response:
            self.ngo_token = response['token']
            return True
        return False

    def test_donor_registration(self):
        """Test donor registration"""
        timestamp = datetime.now().strftime("%H%M%S")
        donor_data = {
            "name": f"Test Donor {timestamp}",
            "email": f"testdonor{timestamp}@example.com",
            "phone": f"+91-98765{timestamp[-5:]}",
            "password": "testpass123",
            "role": "donor"
        }
        
        success, response = self.run_test(
            "Donor Registration",
            "POST",
            "auth/register",
            200,
            data=donor_data
        )
        if success and 'token' in response:
            self.donor_token = response['token']
            self.donor_id = response['id']
            return True
        return False

    def test_admin_stats(self):
        """Test admin stats endpoint"""
        if not self.admin_token:
            self.log_test("Admin Stats", False, "No admin token available")
            return False
            
        success, response = self.run_test(
            "Admin Stats",
            "GET",
            "admin/stats",
            200,
            token=self.admin_token
        )
        
        if success:
            required_fields = ['total_donations', 'active_donations', 'completed_donations', 'total_donors', 'total_ngos']
            missing_fields = [field for field in required_fields if field not in response]
            if missing_fields:
                self.log_test("Admin Stats Fields", False, f"Missing fields: {missing_fields}")
                return False
            else:
                self.log_test("Admin Stats Fields", True, "All required fields present")
        
        return success

    def test_admin_users(self):
        """Test admin users endpoint"""
        if not self.admin_token:
            self.log_test("Admin Users", False, "No admin token available")
            return False
            
        return self.run_test(
            "Admin Users List",
            "GET",
            "admin/users",
            200,
            token=self.admin_token
        )[0]

    def test_admin_donations(self):
        """Test admin donations endpoint"""
        if not self.admin_token:
            self.log_test("Admin Donations", False, "No admin token available")
            return False
            
        return self.run_test(
            "Admin Donations List",
            "GET",
            "admin/donations",
            200,
            token=self.admin_token
        )[0]

    def test_donor_donations_list(self):
        """Test donor donations list"""
        if not self.donor_token:
            self.log_test("Donor Donations List", False, "No donor token available")
            return False
            
        return self.run_test(
            "Donor Donations List",
            "GET",
            "donations",
            200,
            token=self.donor_token
        )[0]

    def test_ngo_donations_list(self):
        """Test NGO donations list"""
        if not self.ngo_token:
            self.log_test("NGO Donations List", False, "No NGO token available")
            return False
            
        return self.run_test(
            "NGO Donations List",
            "GET",
            "donations",
            200,
            token=self.ngo_token
        )[0]

    def test_map_donations(self):
        """Test map donations endpoint"""
        if not self.ngo_token:
            self.log_test("Map Donations", False, "No NGO token available")
            return False
            
        return self.run_test(
            "Map Donations",
            "GET",
            "donations/map/available",
            200,
            token=self.ngo_token
        )[0]

    def test_nearby_ngos(self):
        """Test nearby NGOs endpoint"""
        if not self.donor_token:
            self.log_test("Nearby NGOs", False, "No donor token available")
            return False
            
        return self.run_test(
            "Nearby NGOs",
            "GET",
            "ngos/nearby?lat=22.7196&lng=75.8577",
            200,
            token=self.donor_token
        )[0]

    def test_notifications(self):
        """Test notifications endpoint"""
        if not self.donor_token:
            self.log_test("Notifications", False, "No donor token available")
            return False
            
        return self.run_test(
            "Notifications",
            "GET",
            "notifications",
            200,
            token=self.donor_token
        )[0]

    def test_create_donation(self):
        """Test creating a donation"""
        if not self.donor_token:
            self.log_test("Create Donation", False, "No donor token available")
            return False, None

        # Create a simple base64 image for testing
        sample_image = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
        
        donation_data = {
            "food_name": "Test Rice Donation",
            "quantity": "5 kg",
            "food_type": "Rice",
            "pickup_address": "Test Address, Indore",
            "latitude": 22.7196,
            "longitude": 75.8577,
            "cooking_time": (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat(),
            "photos": [sample_image]
        }
        
        success, response = self.run_test(
            "Create Donation",
            "POST",
            "donations",
            200,
            data=donation_data,
            token=self.donor_token
        )
        
        if success and 'id' in response:
            return True, response['id']
        return False, None

    def test_ai_analysis(self):
        """Test AI food analysis endpoint"""
        if not self.donor_token:
            self.log_test("AI Analysis", False, "No donor token available")
            return False

        # Simple test image
        sample_image = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
        
        analysis_data = {
            "photos": [sample_image],
            "food_type": "Rice",
            "cooking_time": datetime.now(timezone.utc).isoformat()
        }
        
        # AI analysis might take longer and could fail due to API key issues
        try:
            url = f"{self.base_url}/api/donations/analyze"
            headers = {
                'Content-Type': 'application/json',
                'Authorization': f'Bearer {self.donor_token}'
            }
            response = requests.post(url, json=analysis_data, headers=headers, timeout=30)
            
            if response.status_code == 200:
                result = response.json()
                if 'status' in result and 'reason' in result:
                    self.log_test("AI Analysis", True, f"Status: {result.get('status')}")
                    return True
                else:
                    self.log_test("AI Analysis", False, "Invalid response format")
                    return False
            else:
                error_msg = "Unknown error"
                try:
                    error_data = response.json()
                    error_msg = error_data.get('detail', str(response.status_code))
                except:
                    error_msg = f"HTTP {response.status_code}"
                self.log_test("AI Analysis", False, f"API Error: {error_msg}")
                return False
                
        except Exception as e:
            self.log_test("AI Analysis", False, f"Request failed: {str(e)}")
            return False

    def test_accept_donation_flow(self, donation_id):
        """Test accepting a donation"""
        if not self.ngo_token or not donation_id:
            self.log_test("Accept Donation", False, "No NGO token or donation ID")
            return False

        accept_data = {
            "pickup_time": (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
        }
        
        success, response = self.run_test(
            "Accept Donation",
            "POST",
            f"donations/{donation_id}/accept",
            200,
            data=accept_data,
            token=self.ngo_token
        )
        
        return success

    def test_get_donation_detail(self, donation_id):
        """Test getting donation details"""
        if not donation_id:
            self.log_test("Get Donation Detail", False, "No donation ID")
            return False

        return self.run_test(
            "Get Donation Detail",
            "GET",
            f"donations/{donation_id}",
            200,
            token=self.donor_token
        )[0]

    def run_all_tests(self):
        """Run all API tests"""
        print("🚀 Starting Smart Food Bridge API Tests")
        print("=" * 50)
        
        # Authentication tests
        print("\n📋 Authentication Tests")
        admin_login_success = self.test_admin_login()
        ngo_login_success = self.test_ngo_login()
        donor_reg_success = self.test_donor_registration()
        
        # Admin endpoints
        if admin_login_success:
            print("\n👑 Admin Endpoint Tests")
            self.test_admin_stats()
            self.test_admin_users()
            self.test_admin_donations()
        
        # Donor endpoints
        if donor_reg_success:
            print("\n❤️ Donor Endpoint Tests")
            self.test_donor_donations_list()
            self.test_nearby_ngos()
            self.test_notifications()
            
            # Create donation and test flow
            print("\n🍽️ Donation Flow Tests")
            donation_created, donation_id = self.test_create_donation()
            if donation_created:
                self.test_get_donation_detail(donation_id)
                
                # Test NGO accepting donation
                if ngo_login_success:
                    self.test_accept_donation_flow(donation_id)
        
        # NGO endpoints
        if ngo_login_success:
            print("\n🏢 NGO Endpoint Tests")
            self.test_ngo_donations_list()
            self.test_map_donations()
        
        # AI Analysis (might fail due to API key issues)
        if donor_reg_success:
            print("\n🤖 AI Analysis Test")
            self.test_ai_analysis()
        
        # Print summary
        print("\n" + "=" * 50)
        print(f"📊 Test Summary: {self.tests_passed}/{self.tests_run} tests passed")
        
        if self.tests_passed == self.tests_run:
            print("🎉 All tests passed!")
            return 0
        else:
            print("⚠️ Some tests failed. Check the details above.")
            return 1

def main():
    tester = SmartFoodBridgeAPITester()
    return tester.run_all_tests()

if __name__ == "__main__":
    sys.exit(main())